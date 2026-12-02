'use client';

import {
  useCallback,
  useEffect,
  useState,
  type ChangeEvent,
  type ClipboardEvent,
  type DragEvent,
} from 'react';
import Image from 'next/image';
import {
  AlertTriangle,
  Check,
  Copy,
  ImagePlus,
  Monitor,
  RefreshCw,
  Smartphone,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  IMAGE_ASPECT_RATIOS,
  IMAGE_ASPECT_RATIO_SPECS,
  IMAGE_PROMPT_TOOLS,
  LINKEDIN_IMAGE_UPLOAD_LIMITS,
  type ImageAspectRatio,
  type ImagePromptTool,
} from '@/constants/linkedin-images';
import { API_ROUTES } from '@/constants/routes';
import { Button, FormField, Input, Select, useToast } from '@/components/ui';
import { http } from '@/lib/http';
import { cn } from '@/lib/utils';
import type { LinkedinPostRecord } from '@/types/linkedin';
import type {
  LinkedinImagePromptItem,
  LinkedinPostImageState,
} from '@/types/linkedin-images';

export interface PostImageTabProps {
  postId: string | null;
  postTitle: string;
  postBody: string;
  initialImage?: LinkedinPostImageState | null;
  mediaUrl: string;
  mediaAlt: string;
  onImageChange: (next: {
    image?: LinkedinPostImageState;
    mediaUrl: string;
    mediaAlt: string;
  }) => void;
  onEnsureSavedDraft?: () => Promise<string | null>;
}

const TOOL_LABELS: Record<ImagePromptTool, string> = {
  general: 'General (Any Tool)',
  gemini: 'Gemini / Imagen',
  midjourney: 'Midjourney',
  'dalle-style': 'DALL·E / GPT Image',
};

function formatPromptPreviewForTool(
  basePrompt: string,
  tool: ImagePromptTool,
  aspectRatio: ImageAspectRatio,
): string {
  const cleaned = basePrompt.trim();
  if (tool === 'midjourney') {
    const ar = aspectRatio === '1.91:1' ? '16:9' : aspectRatio;
    return `${cleaned} --ar ${ar} --v 6.1 --style raw --no text watermark logo`;
  }
  if (tool === 'gemini') {
    return `${cleaned} Aspect ratio ${aspectRatio}. Ultra-clean composition, no embedded text, no watermarks.`;
  }
  if (tool === 'dalle-style') {
    return `Create a crisp editorial visual (${IMAGE_ASPECT_RATIO_SPECS[aspectRatio].label}): ${cleaned} Strictly avoid text, letters, or logos inside the artwork.`;
  }
  return cleaned;
}

function checkAspectRatioWarning(
  width: number | null,
  height: number | null,
  target: ImageAspectRatio,
): string | null {
  if (!width || !height) return null;
  const actual = width / height;
  const expected = IMAGE_ASPECT_RATIO_SPECS[target].ratio;
  const diff = Math.abs(actual - expected) / expected;
  if (diff > 0.22) {
    return `Uploaded image is ${width}×${height} (${actual.toFixed(2)}:1), which differs from target ${target}. LinkedIn may crop edges.`;
  }
  return null;
}

export function PostImageTab({
  postId,
  postTitle,
  postBody,
  initialImage,
  mediaUrl,
  mediaAlt,
  onImageChange,
  onEnsureSavedDraft,
}: PostImageTabProps) {
  const toast = useToast();
  const [imageState, setImageState] = useState<LinkedinPostImageState | null>(initialImage ?? null);
  const [tool, setTool] = useState<ImagePromptTool>('general');
  const [aspectRatio, setAspectRatio] = useState<ImageAspectRatio>(
    initialImage?.prompts?.[initialImage.selectedPromptIndex ?? 0]?.aspectRatio ?? '1:1',
  );
  const [instruction, setInstruction] = useState('');
  const [altText, setAltText] = useState(initialImage?.altText || mediaAlt || '');
  const [required, setRequired] = useState(Boolean(initialImage?.required));
  const [previewDevice, setPreviewDevice] = useState<'desktop' | 'mobile'>('desktop');
  const [isGenerating, setIsGenerating] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [isSavingMeta, setIsSavingMeta] = useState(false);
  const [copiedIdx, setCopiedIdx] = useState<number | null>(null);
  const [dragActive, setDragActive] = useState(false);

  useEffect(() => {
    setImageState(initialImage ?? null);
    const activeAr = initialImage?.prompts?.[initialImage.selectedPromptIndex ?? 0]?.aspectRatio;
    if (activeAr) setAspectRatio(activeAr);
    setAltText(initialImage?.altText || mediaAlt || '');
    setRequired(Boolean(initialImage?.required));
  }, [initialImage, mediaAlt]);

  const effectiveUrl = imageState?.asset?.url || mediaUrl || '';
  const prompts: LinkedinImagePromptItem[] = imageState?.prompts ?? [];
  const selectedPromptIndex = imageState?.selectedPromptIndex ?? 0;

  const resolvePostId = useCallback(async (): Promise<string | null> => {
    if (postId) return postId;
    if (onEnsureSavedDraft) {
      return onEnsureSavedDraft();
    }
    toast.error('Save the draft first to generate image prompts or upload a post image.');
    return null;
  }, [onEnsureSavedDraft, postId, toast]);

  const handleGeneratePrompts = async () => {
    const id = await resolvePostId();
    if (!id) return;
    setIsGenerating(true);
    try {
      const res = await http.post<{ post: LinkedinPostRecord; prompts: LinkedinImagePromptItem[] }>(
        API_ROUTES.ADMIN_LINKEDIN_POST_IMAGE_PROMPTS(id),
        {
          tool,
          aspectRatio,
          instruction: instruction.trim() || undefined,
        },
      );
      if (res.data?.post?.image) {
        setImageState(res.data.post.image);
        onImageChange({
          image: res.data.post.image,
          mediaUrl: res.data.post.image.asset?.url || mediaUrl,
          mediaAlt: res.data.post.image.altText || mediaAlt,
        });
      }
      toast.success('Generated 3 distinct visual concepts');
      setInstruction('');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to generate image prompts');
    } finally {
      setIsGenerating(false);
    }
  };

  const handleCopyPrompt = async (concept: LinkedinImagePromptItem, idx: number) => {
    const text = formatPromptPreviewForTool(concept.prompt, tool, concept.aspectRatio);
    try {
      await navigator.clipboard.writeText(text);
      setCopiedIdx(idx);
      toast.success(`Copied ${TOOL_LABELS[tool]} prompt`);
      setTimeout(() => setCopiedIdx((prev) => (prev === idx ? null : prev)), 2000);
    } catch {
      toast.error('Clipboard access blocked');
    }
  };

  const handleCopyAll = async () => {
    if (prompts.length === 0) return;
    const bundle = prompts
      .map(
        (c, i) =>
          `Option ${i + 1}: ${c.label} (${c.aspectRatio})\n` +
          `${formatPromptPreviewForTool(c.prompt, tool, c.aspectRatio)}\n` +
          `Avoid: ${c.negativePrompt}\n` +
          `Alt text: ${c.altText}`,
      )
      .join('\n\n---\n\n');
    try {
      await navigator.clipboard.writeText(bundle);
      toast.success('Copied all 3 concepts');
    } catch {
      toast.error('Clipboard access blocked');
    }
  };

  const handleSelectConcept = async (concept: LinkedinImagePromptItem, idx: number) => {
    const id = await resolvePostId();
    if (!id) return;
    setIsSavingMeta(true);
    try {
      const nextAlt = altText.trim()
        ? altText
        : concept.altText.slice(0, LINKEDIN_IMAGE_UPLOAD_LIMITS.ALT_TEXT_MAX_CHARS);
      const res = await http.patch<{ post: LinkedinPostRecord }>(
        API_ROUTES.ADMIN_LINKEDIN_POST_IMAGE(id),
        {
          selectedPromptIndex: idx,
          altText: nextAlt,
        },
      );
      if (res.data?.post?.image) {
        setImageState(res.data.post.image);
        setAltText(res.data.post.image.altText);
        setAspectRatio(concept.aspectRatio);
        onImageChange({
          image: res.data.post.image,
          mediaUrl: res.data.post.image.asset?.url || mediaUrl,
          mediaAlt: res.data.post.image.altText,
        });
      }
      toast.success(`Selected "${concept.label}"`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to save selection');
    } finally {
      setIsSavingMeta(false);
    }
  };

  const uploadFile = async (file: File) => {
    if (file.size > LINKEDIN_IMAGE_UPLOAD_LIMITS.MAX_BYTES) {
      toast.error('Image exceeds 5 MB limit.');
      return;
    }
    const id = await resolvePostId();
    if (!id) return;

    setIsUploading(true);
    try {
      const form = new FormData();
      form.append('file', file);
      const cleanedFileName = file.name
        .replace(/\.[^.]+$/, '')
        .replace(/[-_]+/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
      const effectiveAlt = (
        altText.trim().length >= 4
          ? altText.trim()
          : postTitle.trim().length >= 4
            ? postTitle.trim()
            : cleanedFileName.length >= 4
              ? cleanedFileName
              : 'LinkedIn post visual'
      ).slice(0, LINKEDIN_IMAGE_UPLOAD_LIMITS.ALT_TEXT_MAX_CHARS);
      form.append('altText', effectiveAlt);

      const res = await fetch(API_ROUTES.ADMIN_LINKEDIN_POST_IMAGE(id), {
        method: 'POST',
        body: form,
      });
      const json = (await res.json()) as {
        success: boolean;
        data?: { post?: LinkedinPostRecord };
        error?: { message?: string };
      };
      if (!res.ok || !json.success || !json.data?.post) {
        throw new Error(json.error?.message || 'Image upload failed');
      }

      const nextImg = json.data.post.image;
      setImageState(nextImg ?? null);
      setAltText(nextImg?.altText || json.data.post.mediaAlt || '');
      onImageChange({
        image: nextImg,
        mediaUrl: nextImg?.asset?.url || json.data.post.mediaUrl || '',
        mediaAlt: nextImg?.altText || json.data.post.mediaAlt || '',
      });
      toast.success('Image uploaded, EXIF stripped & attached');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Upload failed');
    } finally {
      setIsUploading(false);
    }
  };

  const handleFileInput = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) void uploadFile(file);
    e.target.value = '';
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragActive(false);
    const file = e.dataTransfer.files?.[0];
    if (file) void uploadFile(file);
  };

  const handlePaste = (e: ClipboardEvent<HTMLDivElement>) => {
    const items = e.clipboardData?.items;
    if (!items) return;
    for (const item of Array.from(items)) {
      if (item.type.startsWith('image/')) {
        const file = item.getAsFile();
        if (file) {
          e.preventDefault();
          void uploadFile(file);
          return;
        }
      }
    }
  };

  const handleSaveMeta = async (overrides?: { required?: boolean }) => {
    const id = await resolvePostId();
    if (!id) return;
    setIsSavingMeta(true);
    try {
      const nextRequired = overrides?.required ?? required;
      const res = await http.patch<{ post: LinkedinPostRecord }>(
        API_ROUTES.ADMIN_LINKEDIN_POST_IMAGE(id),
        {
          required: nextRequired,
          altText: altText.slice(0, LINKEDIN_IMAGE_UPLOAD_LIMITS.ALT_TEXT_MAX_CHARS),
        },
      );
      if (res.data?.post?.image) {
        setImageState(res.data.post.image);
        onImageChange({
          image: res.data.post.image,
          mediaUrl: res.data.post.image.asset?.url || mediaUrl,
          mediaAlt: res.data.post.image.altText,
        });
      }
      toast.success('Image settings saved');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Save failed');
    } finally {
      setIsSavingMeta(false);
    }
  };

  const handleRemoveImage = async () => {
    if (!postId) return;
    setIsUploading(true);
    try {
      const res = await http.delete<{ post: LinkedinPostRecord }>(
        API_ROUTES.ADMIN_LINKEDIN_POST_IMAGE(postId),
      );
      if (res.data?.post?.image) {
        setImageState(res.data.post.image);
        onImageChange({
          image: res.data.post.image,
          mediaUrl: '',
          mediaAlt: '',
        });
      }
      toast.info('Image detached from post');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to remove image');
    } finally {
      setIsUploading(false);
    }
  };

  const ratioWarning = checkAspectRatioWarning(
    imageState?.asset?.width ?? null,
    imageState?.asset?.height ?? null,
    aspectRatio,
  );

  return (
    <div className="space-y-5" onPaste={handlePaste}>
      {/* Controls & Required Toggle */}
      <div className="flex flex-col gap-3 rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h3 className="text-sm font-semibold text-[var(--text-primary)]">
            AI Image Prompts &amp; Attachment
          </h3>
          <p className="text-xs text-[var(--text-muted)]">
            Generate 3 tailored prompts, paste or drag-drop your image (EXIF auto-stripped, max 5 MB).
          </p>
        </div>

        <label className="inline-flex min-h-10 items-center gap-2 rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs font-medium text-[var(--text-primary)] cursor-pointer">
          <input
            type="checkbox"
            checked={required}
            onChange={(e) => {
              const checked = e.target.checked;
              setRequired(checked);
              if (postId) void handleSaveMeta({ required: checked });
            }}
            className="h-4 w-4 accent-[var(--accent-teal)]"
          />
          <span>Image required before publishing</span>
        </label>
      </div>

      {/* Prompt Generator Controls */}
      <div className="space-y-3 rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
        <div className="grid gap-3 sm:grid-cols-3">
          <FormField label="Target Tool Variant" htmlFor="img-tool-select">
            <Select
              id="img-tool-select"
              value={tool}
              onChange={(e) => setTool(e.target.value as ImagePromptTool)}
            >
              {IMAGE_PROMPT_TOOLS.map((t) => (
                <option key={t} value={t}>
                  {TOOL_LABELS[t]}
                </option>
              ))}
            </Select>
          </FormField>

          <FormField label="Aspect Ratio Preset" htmlFor="img-aspect-select">
            <Select
              id="img-aspect-select"
              value={aspectRatio}
              onChange={(e) => setAspectRatio(e.target.value as ImageAspectRatio)}
            >
              {IMAGE_ASPECT_RATIOS.map((ar) => (
                <option key={ar} value={ar}>
                  {IMAGE_ASPECT_RATIO_SPECS[ar].label}
                </option>
              ))}
            </Select>
          </FormField>

          <FormField label="Regenerate Direction (optional)" htmlFor="img-regen-hint">
            <Input
              id="img-regen-hint"
              value={instruction}
              onChange={(e) => setInstruction(e.target.value)}
              placeholder="e.g., cleaner isometric diagram"
            />
          </FormField>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="primary"
            size="sm"
            isLoading={isGenerating}
            onClick={() => void handleGeneratePrompts()}
            leftIcon={
              prompts.length > 0 ? (
                <RefreshCw className="h-3.5 w-3.5" />
              ) : (
                <Sparkles className="h-3.5 w-3.5" />
              )
            }
          >
            {prompts.length > 0 ? 'Regenerate 3 Concepts' : 'Generate 3 Image Prompts'}
          </Button>
          {prompts.length > 0 && (
            <Button
              variant="secondary"
              size="sm"
              onClick={() => void handleCopyAll()}
              leftIcon={<Copy className="h-3.5 w-3.5" />}
            >
              Copy All 3
            </Button>
          )}
        </div>

        {prompts.length > 0 && (
          <div className="grid gap-3 pt-2 lg:grid-cols-3">
            {prompts.map((concept, idx) => {
              const isSelected = selectedPromptIndex === idx;
              const promptBody = formatPromptPreviewForTool(
                concept.prompt,
                tool,
                concept.aspectRatio,
              );
              return (
                <div
                  key={`${concept.label}-${idx}`}
                  className={cn(
                    'flex flex-col justify-between gap-2.5 rounded-[var(--radius-md)] border p-3.5 transition-colors',
                    isSelected
                      ? 'border-[var(--border-accent)] bg-[var(--accent-soft)]'
                      : 'border-[var(--border-subtle)] bg-[var(--bg-elevated)]',
                  )}
                >
                  <div className="space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="text-xs font-semibold text-[var(--text-primary)]">
                          {concept.label}
                        </p>
                        <p className="text-[10px] uppercase tracking-wider text-[var(--text-muted)]">
                          {concept.tool} · {concept.aspectRatio}
                        </p>
                      </div>
                      {isSelected && (
                        <span className="rounded-[var(--radius-sm)] bg-[var(--accent-teal)]/20 px-1.5 py-0.5 text-[10px] font-semibold text-[var(--accent-teal)]">
                          Selected
                        </span>
                      )}
                    </div>

                    <p className="text-xs leading-relaxed text-[var(--text-secondary)]">
                      {promptBody}
                    </p>

                    {concept.overlayText && (
                      <p className="text-[11px] text-[var(--text-muted)]">
                        <strong className="text-[var(--text-primary)]">Overlay:</strong>{' '}
                        {concept.overlayText}
                      </p>
                    )}

                    <p className="text-[11px] text-[var(--text-muted)]">
                      <strong className="text-[var(--text-primary)]">Alt suggestion:</strong>{' '}
                      {concept.altText}
                    </p>
                  </div>

                  <div className="flex items-center gap-1.5 pt-1">
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => void handleCopyPrompt(concept, idx)}
                      leftIcon={
                        copiedIdx === idx ? (
                          <Check className="h-3.5 w-3.5 text-emerald-400" />
                        ) : (
                          <Copy className="h-3.5 w-3.5" />
                        )
                      }
                    >
                      {copiedIdx === idx ? 'Copied' : 'Copy'}
                    </Button>
                    <Button
                      variant={isSelected ? 'ghost' : 'primary'}
                      size="sm"
                      disabled={isSavingMeta}
                      onClick={() => void handleSelectConcept(concept, idx)}
                    >
                      {isSelected ? 'Chosen' : 'Choose'}
                    </Button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Upload Dropzone & Attached Image Preview */}
      <div className="grid gap-4 lg:grid-cols-12">
        <div className="space-y-3 lg:col-span-6">
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setDragActive(true);
            }}
            onDragLeave={() => setDragActive(false)}
            onDrop={handleDrop}
            className={cn(
              'flex flex-col items-center justify-center gap-2 rounded-[var(--radius-md)] border-2 border-dashed p-6 text-center transition-colors',
              dragActive
                ? 'border-[var(--accent-teal)] bg-[var(--accent-soft)]'
                : 'border-[var(--border-strong)] bg-[var(--bg-elevated)]',
            )}
          >
            {isUploading ? (
              <Upload className="h-6 w-6 animate-pulse text-[var(--accent-teal)]" />
            ) : (
              <ImagePlus className="h-6 w-6 text-[var(--accent-teal)]" />
            )}
            <p className="text-xs font-semibold text-[var(--text-primary)]">
              Drag &amp; drop image, paste from clipboard (Ctrl+V), or browse
            </p>
            <p className="text-[11px] text-[var(--text-muted)]">
              PNG, JPEG, WEBP · Max 5 MB · Magic-byte verified &amp; EXIF stripped
            </p>
            <label className="mt-1 inline-flex min-h-10 items-center gap-1.5 rounded-[var(--radius-md)] border border-[var(--border-accent)] bg-[var(--accent-soft)] px-3.5 text-xs font-semibold text-[var(--accent-teal)] cursor-pointer hover:opacity-90">
              <Upload className="h-3.5 w-3.5" />
              <span>{effectiveUrl ? 'Replace Image' : 'Choose Image File'}</span>
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp"
                onChange={handleFileInput}
                className="sr-only"
              />
            </label>
          </div>

          {ratioWarning && (
            <p className="flex items-start gap-2 rounded-[var(--radius-sm)] border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-xs text-amber-200">
              <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              <span>{ratioWarning}</span>
            </p>
          )}

          <FormField
            label={`Alt Text (${altText.length}/${LINKEDIN_IMAGE_UPLOAD_LIMITS.ALT_TEXT_MAX_CHARS} chars)`}
            htmlFor="post-image-alt"
            hint="Accessibility description published directly to LinkedIn."
          >
            <Input
              id="post-image-alt"
              maxLength={LINKEDIN_IMAGE_UPLOAD_LIMITS.ALT_TEXT_MAX_CHARS}
              value={altText}
              onChange={(e) =>
                setAltText(e.target.value.slice(0, LINKEDIN_IMAGE_UPLOAD_LIMITS.ALT_TEXT_MAX_CHARS))
              }
              placeholder="Concise description of the visual for screen readers"
            />
          </FormField>

          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="secondary"
              size="sm"
              isLoading={isSavingMeta}
              onClick={() => void handleSaveMeta()}
            >
              Save Image Details
            </Button>
            {effectiveUrl && postId && (
              <Button
                variant="ghost"
                size="sm"
                isLoading={isUploading}
                onClick={() => void handleRemoveImage()}
                leftIcon={<Trash2 className="h-3.5 w-3.5 text-rose-400" />}
              >
                Remove Image
              </Button>
            )}
          </div>
        </div>

        {/* Mobile / Desktop LinkedIn Card Preview */}
        <div className="space-y-2.5 lg:col-span-6">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-[var(--text-primary)]">
              LinkedIn Feed Image Preview
            </span>
            <div className="inline-flex rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-0.5">
              <button
                type="button"
                onClick={() => setPreviewDevice('desktop')}
                className={cn(
                  'inline-flex items-center gap-1 rounded-[var(--radius-sm)] px-2.5 py-1 text-[11px] font-medium cursor-pointer',
                  previewDevice === 'desktop'
                    ? 'bg-[var(--accent-soft)] text-[var(--accent-teal)]'
                    : 'text-[var(--text-muted)]',
                )}
              >
                <Monitor className="h-3.5 w-3.5" />
                Desktop
              </button>
              <button
                type="button"
                onClick={() => setPreviewDevice('mobile')}
                className={cn(
                  'inline-flex items-center gap-1 rounded-[var(--radius-sm)] px-2.5 py-1 text-[11px] font-medium cursor-pointer',
                  previewDevice === 'mobile'
                    ? 'bg-[var(--accent-soft)] text-[var(--accent-teal)]'
                    : 'text-[var(--text-muted)]',
                )}
              >
                <Smartphone className="h-3.5 w-3.5" />
                Mobile
              </button>
            </div>
          </div>

          <div
            className={cn(
              'mx-auto rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3.5 transition-all',
              previewDevice === 'mobile' ? 'max-w-[340px]' : 'w-full',
            )}
          >
            <p className="text-xs font-semibold text-[var(--text-primary)]">Abhishek Garg</p>
            <p className="text-[11px] text-[var(--text-muted)]">
              Senior AI &amp; Full Stack Engineer · 1m
            </p>
            <p className="mt-2 line-clamp-3 text-xs text-[var(--text-secondary)]">
              {postBody || postTitle || 'Your LinkedIn post text appears above the attached visual...'}
            </p>
            <div
              className={cn(
                'relative mt-3 overflow-hidden rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-elevated)]',
                aspectRatio === '1:1'
                  ? 'aspect-square'
                  : aspectRatio === '4:5'
                    ? 'aspect-[4/5]'
                    : 'aspect-[1.91/1]',
              )}
            >
              {effectiveUrl ? (
                <Image
                  src={effectiveUrl}
                  alt={altText || postTitle || 'LinkedIn post visual'}
                  fill
                  referrerPolicy="no-referrer"
                  className="object-cover"
                />
              ) : (
                <div className="flex h-full flex-col items-center justify-center gap-1.5 p-4 text-center text-xs text-[var(--text-muted)]">
                  <ImagePlus className="h-5 w-5 opacity-60" />
                  <span>No image attached yet ({aspectRatio})</span>
                </div>
              )}
            </div>
            {imageState?.asset?.width && imageState?.asset?.height && (
              <p className="mt-2 text-[10px] text-[var(--text-muted)]">
                {imageState.asset.width}×{imageState.asset.height}px ·{' '}
                {imageState.asset.bytes ? `${Math.round(imageState.asset.bytes / 1024)} KB` : ''} ·
                Status: {imageState.status}
              </p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
