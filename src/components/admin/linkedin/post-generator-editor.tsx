'use client';

import { useEffect, useMemo, useState, type ChangeEvent } from 'react';
import {
  AlertTriangle,
  CalendarClock,
  CalendarX,
  Check,
  Copy,
  ExternalLink,
  ImagePlus,
  Send,
  Sparkles,
  Upload,
} from 'lucide-react';
import {
  LINKEDIN_CTA_STYLES,
  LINKEDIN_EMOJI_LEVELS,
  LINKEDIN_MAX_HASHTAGS,
  LINKEDIN_MAX_POST_CHARS,
  LINKEDIN_POST_LANGUAGES,
  LINKEDIN_POST_LENGTHS,
  LINKEDIN_POST_TONES,
  LINKEDIN_POST_TYPES,
  LINKEDIN_SCHEDULER_DEFAULTS,
  normalizeLinkedinPostType,
  type LinkedinCtaStyle,
  type LinkedinEmojiLevel,
  type LinkedinPostLanguage,
  type LinkedinPostLength,
  type LinkedinPostStatus,
  type LinkedinPostTone,
  type LinkedinPostType,
} from '@/constants/linkedin';
import { API_ROUTES } from '@/constants/routes';
import {
  Button,
  ConfirmDialog,
  FormField,
  Input,
  Select,
  TagInput,
  Textarea,
  useToast,
} from '@/components/ui';
import { http } from '@/lib/http';
import { cn } from '@/lib/utils';
import type {
  ContentIdeaRecord,
  GeneratePostResponseData,
  GeneratedPostVariant,
  LinkedinPostRecord,
  SchedulerSettingsRecord,
  TargetRecord,
} from '@/types/linkedin';
import type { NewsIdeaRecord } from '@/types/news';
import { LinkedinPreview, type PreviewChecklistItem } from './linkedin-preview';
import { PostImageTab } from './post-image-tab';

export interface ComposerSeed {
  postId?: string;
  idea?: ContentIdeaRecord;
  newsItem?: NewsIdeaRecord;
  target?: TargetRecord;
  title?: string;
  customTopic?: string;
  body?: string;
  hashtags?: string[];
  linkUrl?: string;
  linkTitle?: string;
  linkDescription?: string;
  mediaUrl?: string;
  mediaAlt?: string;
  postType?: LinkedinPostType;
  status?: LinkedinPostStatus;
  articleId?: string | null;
  scheduledDate?: string | null;
  preferredTime?: string | null;
  scheduledFor?: string | null;
  autopilot?: boolean;
  verifiedSources?: boolean;
  approved?: boolean;
  suggestedMentions?: string[];
}

export interface PostGeneratorEditorProps {
  seed: ComposerSeed | null;
  targets: TargetRecord[];
  existingPosts: LinkedinPostRecord[];
  settings?: SchedulerSettingsRecord;
  connected: boolean;
  memberName?: string | null;
  onSaved: (post: LinkedinPostRecord) => void;
}

function getTodayDateKeyInTz(tz: string): string {
  try {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: tz,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(new Date());
  } catch {
    return new Date().toISOString().slice(0, 10);
  }
}

export function PostGeneratorEditor({
  seed,
  targets,
  existingPosts,
  settings,
  connected,
  memberName,
  onSaved,
}: PostGeneratorEditorProps) {
  const toast = useToast();
  const timezone = settings?.timezone || LINKEDIN_SCHEDULER_DEFAULTS.TIMEZONE;

  // Generator controls
  const [customTopic, setCustomTopic] = useState('');
  const [sourceIdeaId, setSourceIdeaId] = useState<string | null>(null);
  const [sourceUrl, setSourceUrl] = useState('');
  const [sourceTitle, setSourceTitle] = useState('');
  const [sourceSummary, setSourceSummary] = useState('');
  const [sourceVerified, setSourceVerified] = useState<boolean | null>(null);
  const [targetCompanyId, setTargetCompanyId] = useState('');
  const [postType, setPostType] = useState<LinkedinPostType>('insight');
  const [tone, setTone] = useState<LinkedinPostTone>('professional');
  const [length, setLength] = useState<LinkedinPostLength>('medium');
  const [language, setLanguage] = useState<LinkedinPostLanguage>('English');
  const [hashtagCount, setHashtagCount] = useState(3);
  const [emojiLevel, setEmojiLevel] = useState<LinkedinEmojiLevel>('light');
  const [ctaStyle, setCtaStyle] = useState<LinkedinCtaStyle>('question');

  // Editor state
  const [editingPostId, setEditingPostId] = useState<string | null>(null);
  const [editingStatus, setEditingStatus] = useState<LinkedinPostStatus>('draft');
  const [articleId, setArticleId] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [hook, setHook] = useState('');
  const [body, setBody] = useState('');
  const [hashtags, setHashtags] = useState<string[]>(['#AIEngineering', '#NextJS', '#TypeScript']);
  const [imageIdea, setImageIdea] = useState('');
  const [suggestedMentions, setSuggestedMentions] = useState<string[]>([]);
  const [mediaUrl, setMediaUrl] = useState('');
  const [mediaAlt, setMediaAlt] = useState('');
  const [linkUrl, setLinkUrl] = useState('');
  const [linkTitle, setLinkTitle] = useState('');
  const [linkDescription, setLinkDescription] = useState('');

  // Scheduling state
  const [scheduledDate, setScheduledDate] = useState('');
  const [preferredTime, setPreferredTime] = useState('09:00 AM IST');
  const [autopilot, setAutopilot] = useState(false);

  // Variants + async flags
  const [variants, setVariants] = useState<GeneratedPostVariant[]>([]);
  const [activeVariantId, setActiveVariantId] = useState<string | null>(null);
  const [isGenerating, setIsGenerating] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [isScheduling, setIsScheduling] = useState(false);
  const [isPublishing, setIsPublishing] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [copied, setCopied] = useState(false);
  const [confirmPublishOpen, setConfirmPublishOpen] = useState(false);
  const [editorTab, setEditorTab] = useState<'content' | 'image'>('content');

  useEffect(() => {
    if (!seed) return;
    setEditingPostId(seed.postId ?? null);
    setEditingStatus(seed.status ?? 'draft');
    setArticleId(seed.articleId ?? null);
    setVariants([]);
    setActiveVariantId(null);

    if (seed.newsItem) {
      const item = seed.newsItem;
      const canonicalUrl = item.finalUrl || item.sourceUrl;
      setSourceIdeaId(item.id);
      setSourceUrl(canonicalUrl);
      setSourceTitle(item.title);
      setSourceSummary(
        `${item.summary}${item.whyItMatters ? ` Why it matters: ${item.whyItMatters}` : ''}`,
      );
      setSourceVerified(item.verified);
      setCustomTopic(item.postAngle || item.title);
      setTitle(item.title.slice(0, 140));
      setLinkUrl(canonicalUrl.startsWith('https://') ? canonicalUrl : '');
      setLinkTitle(item.title.slice(0, 140));
      setLinkDescription(item.summary.slice(0, 260));
      if (item.companyId) setTargetCompanyId(item.companyId);
      if (item.category === 'celebration') setPostType('celebration');
      else if (item.category === 'target-companies') setPostType('target-company');
      else setPostType('news');
    } else if (seed.idea) {
      setSourceIdeaId(seed.idea.id);
      setSourceUrl(seed.idea.url);
      setSourceTitle(seed.idea.title);
      setSourceSummary(seed.idea.summary);
      setSourceVerified(null);
      setCustomTopic(seed.idea.title);
      setTitle(seed.idea.title.slice(0, 140));
      setLinkUrl(seed.idea.url.startsWith('https://') ? seed.idea.url : '');
      setLinkTitle(seed.idea.title.slice(0, 140));
      setLinkDescription(seed.idea.summary.slice(0, 260));
      if (seed.idea.companyId) setTargetCompanyId(seed.idea.companyId);
      if (seed.idea.sourceType === 'celebration') setPostType('celebration');
      else if (seed.idea.sourceType === 'target-company') setPostType('target-company');
      else if (seed.idea.sourceType === 'own-activity') setPostType('project');
      else setPostType('news');
    } else {
      setSourceIdeaId(null);
      setSourceVerified(seed.verifiedSources ?? null);
    }

    if (seed.target) {
      setTargetCompanyId(seed.target.id);
      setPostType('target-company');
      if (!seed.idea && !seed.newsItem) {
        setCustomTopic(`Engineering & product insight for ${seed.target.company}`);
        setTitle(`Insight: ${seed.target.company}`);
      }
    }

    if (seed.customTopic) setCustomTopic(seed.customTopic);
    if (seed.title) setTitle(seed.title);
    if (seed.body !== undefined) setBody(seed.body);
    if (seed.hashtags) setHashtags(seed.hashtags);
    if (seed.linkUrl !== undefined) setLinkUrl(seed.linkUrl);
    if (seed.linkTitle !== undefined) setLinkTitle(seed.linkTitle);
    if (seed.linkDescription !== undefined) setLinkDescription(seed.linkDescription);
    if (seed.mediaUrl !== undefined) setMediaUrl(seed.mediaUrl);
    if (seed.mediaAlt !== undefined) setMediaAlt(seed.mediaAlt);
    if (seed.postType) setPostType(seed.postType);
    if (seed.suggestedMentions) setSuggestedMentions(seed.suggestedMentions);
    if (seed.autopilot !== undefined) setAutopilot(seed.autopilot);
    if (seed.preferredTime) setPreferredTime(seed.preferredTime);

    if (seed.scheduledDate) {
      setScheduledDate(seed.scheduledDate);
    } else if (seed.scheduledFor) {
      const dt = new Date(seed.scheduledFor);
      if (!Number.isNaN(dt.getTime())) {
        setScheduledDate(dt.toISOString().slice(0, 10));
      }
    }
  }, [seed]);

  const canonicalType = normalizeLinkedinPostType(postType);
  const autopilotAllowedBySettings = Boolean(
    settings &&
      !settings.globalKillSwitch &&
      settings.autopilotTypes.includes(canonicalType),
  );

  const composedFullText = useMemo(() => {
    const cleanTags = hashtags
      .slice(0, LINKEDIN_MAX_HASHTAGS)
      .map((t) => (t.startsWith('#') ? t : `#${t.replace(/\s+/g, '')}`))
      .join(' ');
    const trimmed = body.trim();
    if (!cleanTags || trimmed.includes(cleanTags)) return trimmed;
    return `${trimmed}\n\n${cleanTags}`;
  }, [body, hashtags]);

  const totalChars = composedFullText.length;
  const overLimit = totalChars > LINKEDIN_MAX_POST_CHARS;

  // Live pre-flight safety checklist + schedule validations
  const { checklist, scheduleErrors, scheduleWarnings } = useMemo(() => {
    const todayKey = getTodayDateKeyInTz(timezone);
    const needsLink = canonicalType === 'news' || canonicalType === 'article-share';
    const hasLink = Boolean(linkUrl.trim()) || /https?:\/\/[^\s)]+/i.test(body);
    const needsVerified =
      (settings?.requireVerifiedSources ?? true) &&
      (canonicalType === 'news' || Boolean(sourceIdeaId));
    const verifiedOk = !needsVerified || sourceVerified !== false;

    const blockedWords = settings?.blockedWords ?? [...LINKEDIN_SCHEDULER_DEFAULTS.BLOCKED_WORDS];
    const hay = `${title}\n${body}\n${hashtags.join(' ')}`.toLowerCase();
    const matchedBanned = blockedWords.filter((w) => w.trim() && hay.includes(w.trim().toLowerCase()));

    const items: PreviewChecklistItem[] = [
      {
        id: 'source_link',
        label: 'Source link present',
        passed: !needsLink || hasLink,
        blocking: needsLink,
        detail: needsLink
          ? hasLink
            ? 'Source URL attached.'
            : 'News/article posts should include a verified source URL.'
          : 'Optional for this post type.',
      },
      {
        id: 'verified_sources',
        label: 'Verified sources',
        passed: verifiedOk,
        blocking: needsVerified,
        detail: verifiedOk
          ? 'Verified or non-news post.'
          : 'Linked news item is unverified — autopilot blocked.',
      },
      {
        id: 'no_banned_words',
        label: 'No banned words',
        passed: matchedBanned.length === 0,
        blocking: true,
        detail:
          matchedBanned.length === 0
            ? 'Clean of blocked phrases.'
            : `Remove: ${matchedBanned.join(', ')}`,
      },
      {
        id: 'char_limit',
        label: `Under ${LINKEDIN_MAX_POST_CHARS} chars`,
        passed: totalChars > 0 && !overLimit,
        blocking: true,
        detail: `${totalChars} / ${LINKEDIN_MAX_POST_CHARS} characters`,
      },
      {
        id: 'hashtag_limit',
        label: `${LINKEDIN_MAX_HASHTAGS} hashtags max`,
        passed: hashtags.length <= LINKEDIN_MAX_HASHTAGS,
        blocking: true,
        detail: `${hashtags.length} / ${LINKEDIN_MAX_HASHTAGS} hashtags`,
      },
    ];

    const errs: string[] = [];
    const warns: string[] = [];

    if (scheduledDate) {
      if (scheduledDate < todayKey) {
        errs.push(`Date ${scheduledDate} is in the past (today in ${timezone} is ${todayKey}).`);
      }
      if (settings?.quietDates.includes(scheduledDate)) {
        errs.push(`${scheduledDate} is configured as a quiet date.`);
      }
      const sameDayCount = existingPosts.filter(
        (p) =>
          p.id !== editingPostId &&
          (p.status === 'scheduled' || p.status === 'posted') &&
          p.scheduledDate === scheduledDate,
      ).length;
      const maxPerDay = settings?.maxPostsPerDay ?? LINKEDIN_SCHEDULER_DEFAULTS.MAX_POSTS_PER_DAY;
      if (sameDayCount >= maxPerDay) {
        errs.push(`Daily cap reached (${sameDayCount}/${maxPerDay} already scheduled on ${scheduledDate}).`);
      }
    }

    // Close duplicate link/title check
    const normLink = linkUrl.trim().toLowerCase().replace(/\/+$/, '');
    const normTitle = title.trim().toLowerCase();
    for (const p of existingPosts) {
      if (p.id === editingPostId || p.status === 'rejected' || p.status === 'skipped') continue;
      if (normLink && p.linkUrl.trim().toLowerCase().replace(/\/+$/, '') === normLink) {
        warns.push(`Duplicate link: "${p.title}" already references this exact URL.`);
        break;
      }
      if (normTitle.length > 16 && p.title.trim().toLowerCase() === normTitle) {
        warns.push(`Duplicate title: "${p.title}" already exists in your queue.`);
        break;
      }
    }

    return { checklist: items, scheduleErrors: errs, scheduleWarnings: warns };
  }, [
    body,
    canonicalType,
    editingPostId,
    existingPosts,
    hashtags,
    linkUrl,
    overLimit,
    scheduledDate,
    settings,
    sourceIdeaId,
    sourceVerified,
    timezone,
    title,
    totalChars,
  ]);

  const applyVariant = (variant: GeneratedPostVariant) => {
    setActiveVariantId(variant.id);
    setHook(variant.hook);
    setBody(variant.body);
    setHashtags(variant.hashtags.slice(0, LINKEDIN_MAX_HASHTAGS));
    setImageIdea(variant.imageIdea);
    setSuggestedMentions(variant.suggestedMentions);
    if (!title.trim()) {
      setTitle(variant.hook.slice(0, 120));
    }
  };

  const handleGenerate = async () => {
    if (!sourceIdeaId && !customTopic.trim() && !targetCompanyId) {
      toast.error('Enter a topic, pick an idea, or choose a target company first.');
      return;
    }
    setIsGenerating(true);
    try {
      const res = await http.post<GeneratePostResponseData>(API_ROUTES.ADMIN_LINKEDIN_GENERATE, {
        ideaId: sourceIdeaId || undefined,
        customTopic: customTopic.trim() || undefined,
        sourceUrl: sourceUrl || undefined,
        sourceTitle: sourceTitle || undefined,
        sourceSummary: sourceSummary || undefined,
        targetCompanyId: targetCompanyId || undefined,
        postType,
        tone,
        length,
        language,
        hashtagCount,
        emojiLevel,
        ctaStyle,
      });

      setVariants(res.data.variants);
      if (res.data.variants[0]) {
        applyVariant(res.data.variants[0]);
      }
      toast.success(`Generated ${res.data.variants.length} variants via ${res.data.modelName}`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to generate LinkedIn variants');
    } finally {
      setIsGenerating(false);
    }
  };

  const handleCopy = async () => {
    if (!composedFullText) {
      toast.error('Write or generate post content before copying.');
      return;
    }
    try {
      await navigator.clipboard.writeText(composedFullText);
      setCopied(true);
      toast.success('Post copied to clipboard');
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      toast.error('Clipboard access denied by browser.');
    }
  };

  const handleImageUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setIsUploading(true);
    try {
      const formData = new FormData();
      const cleanedName = file.name.replace(/\.[^.]+$/, '').replace(/[-_]+/g, ' ').trim();
      const fallbackAlt = mediaAlt.trim() || title.trim() || cleanedName || 'LinkedIn post visual';
      formData.append('file', file);
      formData.append('folder', 'portfolio/linkedin');
      formData.append('alt', fallbackAlt);
      const res = await fetch(API_ROUTES.ADMIN_UPLOAD, {
        method: 'POST',
        body: formData,
        credentials: 'same-origin',
      });
      const json = (await res.json()) as {
        success: boolean;
        data?: { url?: string };
        error?: { message?: string };
      };
      if (!res.ok || !json.success || !json.data?.url) {
        throw new Error(json.error?.message || 'Image upload failed');
      }
      setMediaUrl(json.data.url);
      if (!mediaAlt) setMediaAlt(file.name.replace(/\.[^.]+$/, ''));
      toast.success('Image uploaded to Media Library');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to upload image');
    } finally {
      setIsUploading(false);
      e.target.value = '';
    }
  };

  const saveDraftRecord = async (): Promise<LinkedinPostRecord | null> => {
    if (!title.trim() || !body.trim()) {
      toast.error('Post title and body are required.');
      return null;
    }
    if (overLimit) {
      toast.error(`Post exceeds LinkedIn's ${LINKEDIN_MAX_POST_CHARS}-character limit.`);
      return null;
    }

    const payload = {
      title: title.trim(),
      hook: hook.trim() || body.trim().split('\n')[0]?.slice(0, 220) || '',
      body: body.trim(),
      hashtags: hashtags.slice(0, LINKEDIN_MAX_HASHTAGS),
      imageIdea: imageIdea.trim(),
      postType,
      tone,
      length,
      language,
      ctaStyle,
      status: editingStatus === 'scheduled' ? 'scheduled' : 'draft',
      verifiedSources: sourceVerified !== false,
      mediaUrl: mediaUrl.trim(),
      mediaAlt: mediaAlt.trim(),
      linkUrl: linkUrl.trim(),
      linkTitle: linkTitle.trim(),
      linkDescription: linkDescription.trim(),
      sourceIdeaId,
      targetCompanyId: targetCompanyId || null,
      articleId,
      suggestedMentions,
    };

    const res = editingPostId
      ? await http.patch<LinkedinPostRecord>(
          API_ROUTES.ADMIN_LINKEDIN_POST_ITEM(editingPostId),
          payload,
        )
      : await http.post<LinkedinPostRecord>(API_ROUTES.ADMIN_LINKEDIN_POSTS, payload);

    setEditingPostId(res.data.id);
    setEditingStatus(res.data.status);
    onSaved(res.data);
    return res.data;
  };

  const handleSaveDraft = async () => {
    setIsSaving(true);
    try {
      const saved = await saveDraftRecord();
      if (saved) toast.success('Draft saved');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to save draft');
    } finally {
      setIsSaving(false);
    }
  };

  const handleScheduleOrReschedule = async () => {
    if (!scheduledDate) {
      toast.error(`Pick a schedule date (${timezone}) first.`);
      return;
    }
    if (scheduleErrors.length > 0) {
      toast.error(scheduleErrors[0]);
      return;
    }
    setIsScheduling(true);
    try {
      const saved = await saveDraftRecord();
      if (!saved) return;
      const endpoint =
        editingStatus === 'scheduled'
          ? API_ROUTES.ADMIN_LINKEDIN_POST_RESCHEDULE(saved.id)
          : API_ROUTES.ADMIN_LINKEDIN_POST_SCHEDULE(saved.id);
      const res = await http.post<{ post: LinkedinPostRecord; warnings: string[] }>(endpoint, {
        scheduledDate,
        preferredTime: preferredTime.trim() || null,
        autopilot: autopilot && autopilotAllowedBySettings,
      });
      setEditingStatus(res.data.post.status);
      onSaved(res.data.post);
      toast.success(
        editingStatus === 'scheduled'
          ? `Rescheduled for ${scheduledDate} (${timezone})`
          : `Scheduled for ${scheduledDate} (${timezone})`,
      );
      if (res.data.warnings[0]) {
        toast.info(res.data.warnings[0]);
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to schedule post');
    } finally {
      setIsScheduling(false);
    }
  };

  const handleCancelSchedule = async () => {
    if (!editingPostId) return;
    setIsScheduling(true);
    try {
      const res = await http.delete<LinkedinPostRecord>(
        API_ROUTES.ADMIN_LINKEDIN_POST_SCHEDULE(editingPostId),
      );
      setEditingStatus(res.data.status);
      setScheduledDate('');
      setAutopilot(false);
      onSaved(res.data);
      toast.info('Schedule cancelled — moved back to drafts');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to cancel schedule');
    } finally {
      setIsScheduling(false);
    }
  };

  const handleDuplicate = async () => {
    if (!editingPostId) return;
    setIsSaving(true);
    try {
      const res = await http.post<LinkedinPostRecord>(
        API_ROUTES.ADMIN_LINKEDIN_POST_DUPLICATE(editingPostId),
      );
      setEditingPostId(res.data.id);
      setEditingStatus('draft');
      setTitle(res.data.title);
      setScheduledDate('');
      onSaved(res.data);
      toast.success('Duplicated post as new draft');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Duplicate failed');
    } finally {
      setIsSaving(false);
    }
  };

  const handleConfirmPublishNow = async () => {
    setIsPublishing(true);
    try {
      const saved = await saveDraftRecord();
      if (!saved) return;
      const published = await http.post<LinkedinPostRecord>(
        API_ROUTES.ADMIN_LINKEDIN_POST_POST_NOW(saved.id),
      );
      setEditingStatus(published.data.status);
      setConfirmPublishOpen(false);
      onSaved(published.data);
      toast.success('Published directly to LinkedIn!');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'LinkedIn publish failed');
    } finally {
      setIsPublishing(false);
    }
  };

  return (
    <div className="grid gap-5 xl:grid-cols-12">
      <div className="space-y-5 xl:col-span-7">
        {/* AI Generator Controls */}
        <section className="rounded-[var(--radius-lg)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 sm:p-5">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-[var(--text-primary)]">
                AI Post Generator (3 Variants)
              </h2>
              <p className="text-xs text-[var(--text-muted)]">
                Grounded in source context · never fabricates facts · never auto-tags mentions
              </p>
            </div>
            <Button
              variant="primary"
              size="sm"
              isLoading={isGenerating}
              onClick={handleGenerate}
              leftIcon={<Sparkles className="h-4 w-4" />}
            >
              Generate 3 Variants
            </Button>
          </div>

          <div className="space-y-3.5">
            {sourceUrl && (
              <div
                className={cn(
                  'rounded-[var(--radius-md)] border px-3.5 py-2.5 text-xs',
                  sourceVerified === false
                    ? 'border-amber-500/40 bg-amber-500/10 text-amber-200'
                    : 'border-[var(--border-accent)] bg-[var(--accent-soft)] text-[var(--text-secondary)]',
                )}
              >
                <p className="font-semibold text-[var(--text-primary)]">
                  {sourceVerified === false
                    ? 'Unverified news source attached — verify before autopilot scheduling'
                    : 'Verified source attached — AI will stick strictly to its facts and include this link'}
                </p>
                <a
                  href={sourceUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mt-1 inline-flex items-center gap-1 break-all text-[11px] text-[var(--accent-teal)] hover:underline"
                >
                  <span>{sourceUrl}</span>
                  <ExternalLink className="h-3 w-3 shrink-0" />
                </a>
              </div>
            )}

            <FormField label="Topic / Idea / Angle" htmlFor="li-custom-topic">
              <Textarea
                id="li-custom-topic"
                rows={2}
                value={customTopic}
                onChange={(e) => setCustomTopic(e.target.value)}
                placeholder="Paste a topic, pick a story from News/Ideas, or select a target company..."
              />
            </FormField>

            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <FormField label="Post Type" htmlFor="li-post-type">
                <Select
                  id="li-post-type"
                  value={postType}
                  onChange={(e) => setPostType(e.target.value as LinkedinPostType)}
                >
                  {LINKEDIN_POST_TYPES.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </Select>
              </FormField>

              <FormField label="Tone" htmlFor="li-tone">
                <Select
                  id="li-tone"
                  value={tone}
                  onChange={(e) => setTone(e.target.value as LinkedinPostTone)}
                >
                  {LINKEDIN_POST_TONES.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </Select>
              </FormField>

              <FormField label="Length" htmlFor="li-length">
                <Select
                  id="li-length"
                  value={length}
                  onChange={(e) => setLength(e.target.value as LinkedinPostLength)}
                >
                  {LINKEDIN_POST_LENGTHS.map((l) => (
                    <option key={l} value={l}>
                      {l}
                    </option>
                  ))}
                </Select>
              </FormField>

              <FormField label="Language" htmlFor="li-language">
                <Select
                  id="li-language"
                  value={language}
                  onChange={(e) => setLanguage(e.target.value as LinkedinPostLanguage)}
                >
                  {LINKEDIN_POST_LANGUAGES.map((lang) => (
                    <option key={lang} value={lang}>
                      {lang}
                    </option>
                  ))}
                </Select>
              </FormField>

              <FormField label="Hashtags (0–5)" htmlFor="li-hashtag-count">
                <Select
                  id="li-hashtag-count"
                  value={String(hashtagCount)}
                  onChange={(e) => setHashtagCount(Number(e.target.value))}
                >
                  {[0, 1, 2, 3, 4, 5].map((n) => (
                    <option key={n} value={n}>
                      {n} hashtag{n === 1 ? '' : 's'}
                    </option>
                  ))}
                </Select>
              </FormField>

              <FormField label="Emoji Level" htmlFor="li-emoji">
                <Select
                  id="li-emoji"
                  value={emojiLevel}
                  onChange={(e) => setEmojiLevel(e.target.value as LinkedinEmojiLevel)}
                >
                  {LINKEDIN_EMOJI_LEVELS.map((lvl) => (
                    <option key={lvl} value={lvl}>
                      {lvl}
                    </option>
                  ))}
                </Select>
              </FormField>

              <FormField label="CTA Style" htmlFor="li-cta">
                <Select
                  id="li-cta"
                  value={ctaStyle}
                  onChange={(e) => setCtaStyle(e.target.value as LinkedinCtaStyle)}
                >
                  {LINKEDIN_CTA_STYLES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </Select>
              </FormField>

              <FormField label="Target Company" htmlFor="li-target-company">
                <Select
                  id="li-target-company"
                  value={targetCompanyId}
                  onChange={(e) => setTargetCompanyId(e.target.value)}
                >
                  <option value="">None</option>
                  {targets.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.company}
                    </option>
                  ))}
                </Select>
              </FormField>
            </div>
          </div>

          {variants.length > 0 && (
            <div className="mt-4 border-t border-[var(--border-subtle)] pt-4">
              <p className="mb-2 text-xs font-medium text-[var(--text-secondary)]">
                Pick a generated variant to load into the editor:
              </p>
              <div className="grid gap-2.5 sm:grid-cols-3">
                {variants.map((variant) => {
                  const active = activeVariantId === variant.id;
                  return (
                    <button
                      key={variant.id}
                      type="button"
                      onClick={() => applyVariant(variant)}
                      className={cn(
                        'flex flex-col gap-1.5 rounded-[var(--radius-md)] border p-3 text-left transition-colors cursor-pointer',
                        active
                          ? 'border-[var(--border-accent)] bg-[var(--accent-soft)]'
                          : 'border-[var(--border-subtle)] bg-[var(--bg-elevated)] hover:border-[var(--border-strong)]',
                      )}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-[var(--text-primary)]">
                          {variant.label}
                        </span>
                        <span className="text-[11px] text-[var(--text-muted)]">
                          {variant.charCount}c
                        </span>
                      </div>
                      <p className="line-clamp-3 text-xs text-[var(--text-secondary)]">
                        {variant.hook}
                      </p>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </section>

        {/* Post Editor + Image Tab + Scheduling */}
        <section className="rounded-[var(--radius-lg)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 sm:p-5">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-subtle)] pb-3">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-sm font-semibold text-[var(--text-primary)]">
                Post Editor {editingPostId ? `(${editingStatus})` : '(New Draft)'}
              </h2>
              <div className="inline-flex rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-0.5">
                <button
                  type="button"
                  onClick={() => setEditorTab('content')}
                  className={cn(
                    'rounded-[var(--radius-sm)] px-2.5 py-1 text-xs font-semibold transition-colors cursor-pointer',
                    editorTab === 'content'
                      ? 'bg-[var(--accent-soft)] text-[var(--accent-teal)]'
                      : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]',
                  )}
                >
                  Content
                </button>
                <button
                  type="button"
                  onClick={() => setEditorTab('image')}
                  className={cn(
                    'inline-flex items-center gap-1 rounded-[var(--radius-sm)] px-2.5 py-1 text-xs font-semibold transition-colors cursor-pointer',
                    editorTab === 'image'
                      ? 'bg-[var(--accent-soft)] text-[var(--accent-teal)]'
                      : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]',
                  )}
                >
                  <ImagePlus className="h-3.5 w-3.5" />
                  <span>Image</span>
                </button>
              </div>
            </div>
            <span
              className={cn(
                'text-xs font-medium',
                overLimit ? 'text-rose-400' : 'text-[var(--text-muted)]',
              )}
            >
              {totalChars} / {LINKEDIN_MAX_POST_CHARS} chars
            </span>
          </div>

          {editorTab === 'image' ? (
            <PostImageTab
              postId={editingPostId}
              postTitle={title}
              postBody={body}
              initialImage={
                editingPostId
                  ? existingPosts.find((p) => p.id === editingPostId)?.image ?? null
                  : null
              }
              mediaUrl={mediaUrl}
              mediaAlt={mediaAlt}
              onImageChange={(next) => {
                setMediaUrl(next.mediaUrl);
                setMediaAlt(next.mediaAlt);
                if (editingPostId) {
                  const found = existingPosts.find((p) => p.id === editingPostId);
                  if (found && next.image) {
                    onSaved({
                      ...found,
                      mediaUrl: next.mediaUrl,
                      mediaAlt: next.mediaAlt,
                      image: next.image,
                    });
                  }
                }
              }}
              onEnsureSavedDraft={async () => {
                const saved = await saveDraftRecord();
                return saved ? saved.id : null;
              }}
            />
          ) : (
          <div className="space-y-4">
            <FormField label="Internal Title" htmlFor="li-post-title" required>
              <Input
                id="li-post-title"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g., Multi-model LLM failover patterns in production"
              />
            </FormField>

            <FormField label="Post Body (LinkedIn line breaks preserved)" htmlFor="li-post-body" required>
              <Textarea
                id="li-post-body"
                rows={10}
                value={body}
                onChange={(e) => setBody(e.target.value)}
                placeholder="Write or refine your LinkedIn post here..."
              />
            </FormField>

            <FormField
              label={`Hashtags (max ${LINKEDIN_MAX_HASHTAGS})`}
              hint="Automatically formatted with # and capped at 5."
            >
              <TagInput
                value={hashtags}
                onChange={(next) =>
                  setHashtags(
                    next
                      .slice(0, LINKEDIN_MAX_HASHTAGS)
                      .map((t) => (t.startsWith('#') ? t : `#${t.replace(/\s+/g, '')}`)),
                  )
                }
                maxTags={LINKEDIN_MAX_HASHTAGS}
                suggestions={['#AIEngineering', '#LLM', '#NextJS', '#TypeScript', '#SystemDesign']}
              />
            </FormField>

            {imageIdea && (
              <div className="rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3.5 py-2.5 text-xs text-[var(--text-secondary)]">
                <span className="font-semibold text-[var(--text-primary)]">Suggested visual: </span>
                {imageIdea}
              </div>
            )}

            {/* Media Library & Link Card */}
            <div className="grid gap-3 border-t border-[var(--border-subtle)] pt-4 sm:grid-cols-2">
              <FormField label="Attached Image URL (Cloudinary / HTTPS)" htmlFor="li-media-url">
                <div className="flex gap-2">
                  <Input
                    id="li-media-url"
                    value={mediaUrl}
                    onChange={(e) => setMediaUrl(e.target.value)}
                    placeholder="https://res.cloudinary.com/..."
                  />
                  <label className="inline-flex min-h-11 shrink-0 items-center justify-center gap-1.5 rounded-[var(--radius-md)] border border-[var(--border-strong)] bg-[var(--bg-elevated)] px-3 text-xs font-medium text-[var(--text-primary)] hover:border-[var(--border-accent)] cursor-pointer">
                    {isUploading ? (
                      <Upload className="h-4 w-4 animate-pulse" />
                    ) : (
                      <ImagePlus className="h-4 w-4" />
                    )}
                    <span>Upload</span>
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      onChange={handleImageUpload}
                      className="sr-only"
                    />
                  </label>
                </div>
              </FormField>

              <FormField label="Image Alt Text" htmlFor="li-media-alt">
                <Input
                  id="li-media-alt"
                  value={mediaAlt}
                  onChange={(e) => setMediaAlt(e.target.value)}
                  placeholder="Describe the diagram or screenshot"
                />
              </FormField>

              <FormField label="Source / Link Preview URL" htmlFor="li-link-url">
                <Input
                  id="li-link-url"
                  value={linkUrl}
                  onChange={(e) => setLinkUrl(e.target.value)}
                  placeholder="https://..."
                />
              </FormField>

              <FormField label="Link Preview Title" htmlFor="li-link-title">
                <Input
                  id="li-link-title"
                  value={linkTitle}
                  onChange={(e) => setLinkTitle(e.target.value)}
                  placeholder="Optional card headline"
                />
              </FormField>
            </div>

            {/* Schedule Section */}
            <div className="space-y-3 border-t border-[var(--border-subtle)] pt-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                  Schedule Publishing ({timezone})
                </h3>
                <span className="text-[11px] text-[var(--text-muted)]">
                  Daily cron publishes at 09:00 AM IST
                </span>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <FormField label={`Target Date (${timezone})`} htmlFor="li-schedule-date">
                  <Input
                    id="li-schedule-date"
                    type="date"
                    value={scheduledDate}
                    onChange={(e) => setScheduledDate(e.target.value)}
                  />
                </FormField>

                <FormField label="Preferred Time Label (optional)" htmlFor="li-pref-time">
                  <Input
                    id="li-pref-time"
                    value={preferredTime}
                    onChange={(e) => setPreferredTime(e.target.value)}
                    placeholder="09:00 AM IST"
                  />
                </FormField>
              </div>

              <label
                className={cn(
                  'flex min-h-11 items-center gap-2.5 rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2 text-xs',
                  autopilotAllowedBySettings ? 'cursor-pointer' : 'opacity-60 cursor-not-allowed',
                )}
              >
                <input
                  type="checkbox"
                  checked={autopilot && autopilotAllowedBySettings}
                  disabled={!autopilotAllowedBySettings}
                  onChange={(e) => setAutopilot(e.target.checked)}
                  className="h-4 w-4 accent-[var(--accent-teal)]"
                />
                <span className="text-[var(--text-secondary)]">
                  <strong className="text-[var(--text-primary)]">Post as autopilot</strong> —{' '}
                  {autopilotAllowedBySettings
                    ? 're-runs all safety checks right before sending'
                    : `disabled in Scheduler Settings for "${canonicalType}" posts`}
                </span>
              </label>

              {scheduleErrors.map((err) => (
                <p
                  key={err}
                  className="flex items-start gap-2 rounded-[var(--radius-sm)] border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs text-rose-300"
                >
                  <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                  <span>{err}</span>
                </p>
              ))}

              {scheduleWarnings.map((warn) => (
                <p
                  key={warn}
                  className="flex items-start gap-2 rounded-[var(--radius-sm)] border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-xs text-amber-200"
                >
                  <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                  <span>{warn}</span>
                </p>
              ))}
            </div>

            {/* Action Buttons */}
            <div className="flex flex-wrap items-center gap-2 pt-2">
              <Button variant="secondary" size="sm" isLoading={isSaving} onClick={handleSaveDraft}>
                Save Draft
              </Button>
              <Button
                variant="secondary"
                size="sm"
                isLoading={isScheduling}
                disabled={!scheduledDate || scheduleErrors.length > 0}
                onClick={handleScheduleOrReschedule}
                leftIcon={<CalendarClock className="h-4 w-4" />}
              >
                {editingStatus === 'scheduled' ? 'Reschedule' : 'Schedule'}
              </Button>
              {editingPostId && editingStatus === 'scheduled' && (
                <Button
                  variant="ghost"
                  size="sm"
                  isLoading={isScheduling}
                  onClick={handleCancelSchedule}
                  leftIcon={<CalendarX className="h-4 w-4" />}
                >
                  Cancel Schedule
                </Button>
              )}
              {editingPostId && (
                <Button
                  variant="ghost"
                  size="sm"
                  isLoading={isSaving}
                  onClick={handleDuplicate}
                  leftIcon={<Copy className="h-4 w-4" />}
                >
                  Duplicate
                </Button>
              )}
              <Button
                variant="primary"
                size="sm"
                isLoading={isPublishing}
                disabled={!connected}
                onClick={() => setConfirmPublishOpen(true)}
                leftIcon={<Send className="h-4 w-4" />}
                title={connected ? 'Publish via LinkedIn Posts API' : 'Connect LinkedIn first or use Copy'}
              >
                Post Now
              </Button>
              <Button
                variant="ghost"
                size="sm"
                onClick={handleCopy}
                leftIcon={
                  copied ? <Check className="h-4 w-4 text-emerald-400" /> : <Copy className="h-4 w-4" />
                }
              >
                {copied ? 'Copied' : 'Copy'}
              </Button>
            </div>
          </div>
          )}
        </section>
      </div>

      {/* Live Preview + Pre-flight Safety Checklist */}
      <div className="xl:col-span-5">
        <div className="sticky top-20">
          <LinkedinPreview
            authorName={memberName || 'Abhishek Garg'}
            body={body}
            hashtags={hashtags}
            mediaUrl={mediaUrl}
            mediaAlt={mediaAlt}
            linkUrl={linkUrl}
            linkTitle={linkTitle}
            linkDescription={linkDescription}
            checklist={checklist}
          />
        </div>
      </div>

      <ConfirmDialog
        open={confirmPublishOpen}
        onClose={() => setConfirmPublishOpen(false)}
        isLoading={isPublishing}
        onConfirm={handleConfirmPublishNow}
        title="Publish directly to LinkedIn now?"
        description={`This immediately publishes "${title || 'Untitled post'}" publicly to your connected LinkedIn feed.`}
        confirmLabel="Publish Now"
      />
    </div>
  );
}
