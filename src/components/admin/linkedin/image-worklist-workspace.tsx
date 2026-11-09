'use client';

import { useState, type ChangeEvent } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import {
  Check,
  Copy,
  ImagePlus,
  Palette,
  RefreshCw,
  Sparkles,
  Upload,
} from 'lucide-react';
import {
  IMAGE_ASPECT_RATIOS,
  LINKEDIN_IMAGE_UPLOAD_LIMITS,
  type ImageAspectRatio,
} from '@/constants/linkedin-images';
import { ADMIN_ROUTES, API_ROUTES } from '@/constants/routes';
import {
  Button,
  Drawer,
  EmptyState,
  ErrorState,
  FormField,
  Select,
  Skeleton,
  TagInput,
  Textarea,
  useToast,
} from '@/components/ui';
import { useApi } from '@/hooks/use-api';
import { http } from '@/lib/http';
import { cn } from '@/lib/utils';
import type {
  ImageStyleProfileRecord,
  ImageWorklistResponse,
} from '@/types/linkedin-images';
import { LinkedinSubnav } from './linkedin-subnav';
import { PostImageBadge } from './post-image-badge';

type FilterMode = 'all' | 'needs_attention' | 'none' | 'prompt_ready' | 'attached';

export function ImageWorklistWorkspace() {
  const toast = useToast();
  const [filter, setFilter] = useState<FilterMode>('all');
  const [days, setDays] = useState(14);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [styleDrawerOpen, setStyleDrawerOpen] = useState(false);

  const worklistUrl = `${API_ROUTES.ADMIN_LINKEDIN_IMAGES}?days=${days}&status=${filter}`;
  const worklistApi = useApi<ImageWorklistResponse>(worklistUrl);
  const styleApi = useApi<ImageStyleProfileRecord>(API_ROUTES.ADMIN_LINKEDIN_IMAGE_STYLE);

  // Style profile editor state
  const [brandDescription, setBrandDescription] = useState('');
  const [defaultAspectRatio, setDefaultAspectRatio] = useState<ImageAspectRatio>('1:1');
  const [preferredStyles, setPreferredStyles] = useState<string[]>([]);
  const [forbiddenElements, setForbiddenElements] = useState<string[]>([]);
  const [colorPalette, setColorPalette] = useState<string[]>([]);
  const [savingStyle, setSavingStyle] = useState(false);

  const openStyleDrawer = () => {
    const profile = styleApi.data;
    if (profile) {
      setBrandDescription(profile.brandDescription);
      setDefaultAspectRatio(profile.defaultAspectRatio);
      setPreferredStyles(profile.preferredStyles);
      setForbiddenElements(profile.forbiddenElements);
      setColorPalette(profile.colorPalette);
    }
    setStyleDrawerOpen(true);
  };

  const handleSaveStyleProfile = async () => {
    setSavingStyle(true);
    try {
      await http.put(API_ROUTES.ADMIN_LINKEDIN_IMAGE_STYLE, {
        brandDescription,
        defaultAspectRatio,
        preferredStyles,
        forbiddenElements,
        colorPalette,
      });
      toast.success('Image style profile updated');
      await styleApi.mutate();
      setStyleDrawerOpen(false);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to save style profile');
    } finally {
      setSavingStyle(false);
    }
  };

  const handleGeneratePrompts = async (postId: string) => {
    setBusyId(`prompt-${postId}`);
    try {
      await http.post(API_ROUTES.ADMIN_LINKEDIN_POST_IMAGE_PROMPTS(postId), {
        aspectRatio: styleApi.data?.defaultAspectRatio ?? '1:1',
        tool: 'general',
      });
      toast.success('Generated 3 image prompts');
      await worklistApi.mutate();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Prompt generation failed');
    } finally {
      setBusyId(null);
    }
  };

  const handleCopyPrompt = async (postId: string, promptText: string) => {
    try {
      await navigator.clipboard.writeText(promptText);
      setCopiedId(postId);
      toast.success('Prompt copied to clipboard');
      setTimeout(() => setCopiedId((prev) => (prev === postId ? null : prev)), 2000);
    } catch {
      toast.error('Clipboard access blocked');
    }
  };

  const handleQuickUpload = async (postId: string, e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (file.size > LINKEDIN_IMAGE_UPLOAD_LIMITS.MAX_BYTES) {
      toast.error('Image exceeds 5 MB limit');
      return;
    }

    setBusyId(`upload-${postId}`);
    try {
      const form = new FormData();
      form.append('file', file);
      const res = await fetch(API_ROUTES.ADMIN_LINKEDIN_POST_IMAGE(postId), {
        method: 'POST',
        body: form,
      });
      const json = (await res.json()) as { success: boolean; error?: { message?: string } };
      if (!res.ok || !json.success) {
        throw new Error(json.error?.message || 'Upload failed');
      }
      toast.success('Image attached to post');
      await worklistApi.mutate();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Upload failed');
    } finally {
      setBusyId(null);
    }
  };

  const items = worklistApi.data?.items ?? [];
  const summary = worklistApi.data?.summary ?? {
    total: 0,
    needsImage: 0,
    promptReady: 0,
    attached: 0,
    failed: 0,
    urgentMissing: 0,
  };

  return (
    <div className="space-y-5">
      <LinkedinSubnav />

      {/* Header */}
      <div className="flex flex-col gap-3 rounded-[var(--radius-lg)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5">
        <div>
          <h1 className="text-lg font-bold text-[var(--text-primary)]">
            LinkedIn Post Images Worklist
          </h1>
          <p className="text-xs text-[var(--text-muted)]">
            Upcoming posts in the next {days} days — copy AI prompts and batch-upload finished
            visuals.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="w-36">
            <Select
              aria-label="Time window"
              value={String(days)}
              onChange={(e) => setDays(Number(e.target.value))}
            >
              <option value="7">Next 7 days</option>
              <option value="14">Next 14 days</option>
              <option value="30">Next 30 days</option>
            </Select>
          </div>
          <Button
            variant="secondary"
            size="sm"
            onClick={openStyleDrawer}
            leftIcon={<Palette className="h-4 w-4" />}
          >
            Image Style Profile
          </Button>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => void worklistApi.mutate()}
            leftIcon={<RefreshCw className="h-3.5 w-3.5" />}
          >
            Refresh
          </Button>
        </div>
      </div>

      {/* Filter Bar */}
      <div className="flex flex-wrap items-center gap-2">
        {(
          [
            { id: 'all', label: `All (${summary.total})` },
            { id: 'needs_attention', label: `Needs Attention (${summary.needsImage + summary.promptReady + summary.failed})` },
            { id: 'none', label: `Needs Image (${summary.needsImage})` },
            { id: 'prompt_ready', label: `Prompt Ready (${summary.promptReady})` },
            { id: 'attached', label: `Image Attached (${summary.attached})` },
          ] as Array<{ id: FilterMode; label: string }>
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setFilter(tab.id)}
            className={cn(
              'min-h-10 rounded-[var(--radius-md)] border px-3.5 text-xs font-semibold transition-colors cursor-pointer',
              filter === tab.id
                ? 'border-[var(--border-accent)] bg-[var(--accent-soft)] text-[var(--accent-teal)]'
                : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]',
            )}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* List */}
      {worklistApi.isLoading ? (
        <div className="space-y-3">
          <Skeleton className="h-28 w-full" />
          <Skeleton className="h-28 w-full" />
        </div>
      ) : worklistApi.error ? (
        <ErrorState
          title="Failed to load image worklist"
          description={worklistApi.error.message}
          onRetry={() => void worklistApi.mutate()}
        />
      ) : items.length === 0 ? (
        <EmptyState
          icon={<ImagePlus className="h-5 w-5" />}
          title="No upcoming posts match this filter"
          description="All scheduled posts in this window are sorted, or switch filters to see attached visuals."
        />
      ) : (
        <div className="space-y-3">
          {items.map((item) => {
            const activePrompt =
              item.image.prompts[item.image.selectedPromptIndex] ??
              item.image.prompts[0] ??
              null;
            const previewUrl = item.image.asset?.url || '';
            const isPromptBusy = busyId === `prompt-${item.postId}`;
            const isUploadBusy = busyId === `upload-${item.postId}`;

            return (
              <article
                key={item.postId}
                className="flex flex-col gap-4 rounded-[var(--radius-lg)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 lg:flex-row lg:items-center lg:justify-between"
              >
                <div className="flex min-w-0 flex-1 items-start gap-3.5">
                  <div className="relative h-20 w-32 shrink-0 overflow-hidden rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-elevated)]">
                    {previewUrl ? (
                      <Image
                        src={previewUrl}
                        alt={item.image.altText || item.title}
                        fill
                        referrerPolicy="no-referrer"
                        className="object-cover"
                      />
                    ) : (
                      <div className="flex h-full items-center justify-center text-[var(--text-muted)]">
                        <ImagePlus className="h-5 w-5 opacity-50" />
                      </div>
                    )}
                  </div>

                  <div className="min-w-0 flex-1 space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-xs font-semibold text-amber-300">
                        {item.scheduledDate || 'Unscheduled'}
                      </span>
                      <span className="rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-1.5 py-0.5 text-[10px] font-semibold uppercase text-[var(--text-muted)]">
                        {item.status.replace('_', ' ')}
                      </span>
                      <PostImageBadge
                        post={{ image: item.image, mediaUrl: previewUrl, media: [] }}
                      />
                      {item.daysUntil !== null && item.daysUntil <= 2 && !previewUrl && (
                        <span className="rounded-[var(--radius-sm)] border border-rose-500/40 bg-rose-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-rose-300">
                          Due in {item.daysUntil}d
                        </span>
                      )}
                    </div>

                    <h2 className="truncate text-sm font-semibold text-[var(--text-primary)]">
                      {item.title}
                    </h2>

                    {activePrompt ? (
                      <p className="line-clamp-2 text-xs text-[var(--text-secondary)]">
                        <strong className="text-[var(--text-primary)]">{activePrompt.label}:</strong>{' '}
                        {activePrompt.prompt}
                      </p>
                    ) : (
                      <p className="text-xs text-[var(--text-muted)]">
                        No visual prompt generated yet. Generate 3 tailored concepts in one click.
                      </p>
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 lg:shrink-0">
                  {activePrompt ? (
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => void handleCopyPrompt(item.postId, activePrompt.prompt)}
                      leftIcon={
                        copiedId === item.postId ? (
                          <Check className="h-3.5 w-3.5 text-emerald-400" />
                        ) : (
                          <Copy className="h-3.5 w-3.5" />
                        )
                      }
                    >
                      {copiedId === item.postId ? 'Copied' : 'Copy Prompt'}
                    </Button>
                  ) : (
                    <Button
                      variant="secondary"
                      size="sm"
                      isLoading={isPromptBusy}
                      onClick={() => void handleGeneratePrompts(item.postId)}
                      leftIcon={<Sparkles className="h-3.5 w-3.5" />}
                    >
                      Generate Prompts
                    </Button>
                  )}

                  <label className="inline-flex min-h-9 items-center gap-1.5 rounded-[var(--radius-md)] border border-[var(--border-accent)] bg-[var(--accent-soft)] px-3 text-xs font-semibold text-[var(--accent-teal)] cursor-pointer hover:opacity-90">
                    <Upload className={cn('h-3.5 w-3.5', isUploadBusy && 'animate-pulse')} />
                    <span>{previewUrl ? 'Replace' : 'Upload'}</span>
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      disabled={isUploadBusy}
                      onChange={(e) => void handleQuickUpload(item.postId, e)}
                      className="sr-only"
                    />
                  </label>

                  <Link
                    href={`${ADMIN_ROUTES.LINKEDIN}?postId=${encodeURIComponent(item.postId)}`}
                    className="inline-flex min-h-9 items-center rounded-[var(--radius-md)] border border-[var(--border-subtle)] px-3 text-xs font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]"
                  >
                    Open
                  </Link>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Style Profile Drawer */}
      <Drawer
        open={styleDrawerOpen}
        onClose={() => setStyleDrawerOpen(false)}
        title="Brand Image Style Profile"
        description="Shared visual DNA injected into every generated LinkedIn image prompt."
      >
        <div className="space-y-4">
          <FormField label="Brand Color Palette (Hex codes)">
            <TagInput
              value={colorPalette}
              onChange={setColorPalette}
              maxTags={8}
              suggestions={['#050A14', '#14B8A6', '#0EA5E9', '#F8FAFC']}
            />
          </FormField>

          <FormField label="Brand Visual Description" htmlFor="style-visual-dir">
            <Textarea
              id="style-visual-dir"
              rows={4}
              value={brandDescription}
              onChange={(e) => setBrandDescription(e.target.value)}
            />
          </FormField>

          <FormField label="Preferred Visual Styles">
            <TagInput
              value={preferredStyles}
              onChange={setPreferredStyles}
              maxTags={8}
              suggestions={[
                'Editorial geometric minimalism',
                'Clean architectural isometric illustration',
                'Structured technical diagram',
              ]}
            />
          </FormField>

          <FormField label="Forbidden Elements (Negative prompt defaults)">
            <TagInput
              value={forbiddenElements}
              onChange={setForbiddenElements}
              maxTags={12}
              suggestions={['cluttered text', 'neon cyberpunk', 'stock handshake', 'watermarks']}
            />
          </FormField>

          <FormField label="Default Aspect Ratio" htmlFor="style-default-ar">
            <Select
              id="style-default-ar"
              value={defaultAspectRatio}
              onChange={(e) => setDefaultAspectRatio(e.target.value as ImageAspectRatio)}
            >
              {IMAGE_ASPECT_RATIOS.map((ar) => (
                <option key={ar} value={ar}>
                  {ar}
                </option>
              ))}
            </Select>
          </FormField>

          <div className="flex justify-end gap-2 pt-2">
            <Button variant="ghost" size="sm" onClick={() => setStyleDrawerOpen(false)}>
              Cancel
            </Button>
            <Button
              variant="primary"
              size="sm"
              isLoading={savingStyle}
              onClick={() => void handleSaveStyleProfile()}
            >
              Save Style Profile
            </Button>
          </div>
        </div>
      </Drawer>
    </div>
  );
}
