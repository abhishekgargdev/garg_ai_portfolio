import sharp from 'sharp';
import { z } from 'zod';
import { ERROR_CODES } from '@/constants/errors';
import {
  DEFAULT_IMAGE_STYLE_PROFILE,
  IMAGE_ASPECT_RATIOS,
  IMAGE_ASPECT_RATIO_SPECS,
  LINKEDIN_IMAGE_UPLOAD_LIMITS,
  type ImageAspectRatio,
  type ImagePromptTool,
  type LinkedinImageStatus,
} from '@/constants/linkedin-images';
import { ADMIN_ROUTES } from '@/constants/routes';
import { generate } from '@/lib/ai';
import {
  isCloudinaryConfigured,
  uploadLinkedinPostImageBuffer,
} from '@/lib/cloudinary';
import { connectDB, isDatabaseConfigured } from '@/lib/db';
import { AppError } from '@/lib/errors';
import { diffDateKeys, getTodayInTimezone } from '@/lib/linkedin/timezone';
import { logger } from '@/lib/logger';
import {
  ImageStyleProfileModel,
  type ImageStyleProfileDocument,
} from '@/models/image-style-profile.model';
import { MediaAssetModel } from '@/models/media-asset.model';
import { celebrationRepository } from '@/repositories/celebration.repository';
import { linkedinSchedulerRepository } from '@/repositories/linkedin-scheduler.repository';
import { linkedinRepository } from '@/repositories/linkedin.repository';
import { notificationRepository } from '@/repositories/notification.repository';
import type {
  GenerateImagePromptsInput,
  ImageStyleProfileRecord,
  ImageStyleProfileUpdateInput,
  ImageWorklistItem,
  ImageWorklistQueryInput,
  LinkedinImageAsset,
  LinkedinImagePromptItem,
  LinkedinPostImageState,
  PatchPostImageInput,
} from '@/types/linkedin-images';
import type { LinkedinPostRecord } from '@/types/linkedin';

const aiImagePromptsSchema = z.object({
  prompts: z
    .array(
      z.object({
        label: z.string().min(2).max(100),
        conceptType: z.enum(['abstract-minimal', 'illustrative-scene', 'data-diagram']).optional(),
        aspectRatio: z.enum(IMAGE_ASPECT_RATIOS).default('1:1'),
        prompt: z.string().min(15).max(1800),
        negativePrompt: z.string().max(600).default(''),
        overlayText: z.string().max(80).default(''),
        altText: z.string().max(180).default(''),
        whyItFits: z.string().max(260).default(''),
      }),
    )
    .min(1)
    .max(6),
});

let memoryStyleProfile: ImageStyleProfileRecord = {
  brandDescription: DEFAULT_IMAGE_STYLE_PROFILE.brandDescription,
  defaultAspectRatio: DEFAULT_IMAGE_STYLE_PROFILE.defaultAspectRatio,
  preferredStyles: [...DEFAULT_IMAGE_STYLE_PROFILE.preferredStyles],
  forbiddenElements: [...DEFAULT_IMAGE_STYLE_PROFILE.forbiddenElements],
  colorPalette: [...DEFAULT_IMAGE_STYLE_PROFILE.colorPalette],
  updatedAt: new Date().toISOString(),
};

export function createDefaultPostImageState(
  post?: Pick<LinkedinPostRecord, 'mediaUrl' | 'mediaAlt' | 'image'>,
): LinkedinPostImageState {
  if (post?.image) {
    return {
      required: Boolean(post.image.required),
      status: post.image.status ?? 'none',
      prompts: Array.isArray(post.image.prompts) ? post.image.prompts : [],
      selectedPromptIndex: post.image.selectedPromptIndex ?? 0,
      asset: post.image.asset ?? null,
      altText: post.image.altText ?? post.mediaAlt ?? '',
      linkedinImageUrn: post.image.linkedinImageUrn ?? null,
      uploadError: post.image.uploadError ?? null,
    };
  }
  const hasLegacyMedia = Boolean(post?.mediaUrl?.trim());
  return {
    required: false,
    status: hasLegacyMedia ? 'attached' : 'none',
    prompts: [],
    selectedPromptIndex: 0,
    asset: hasLegacyMedia
      ? {
          url: post!.mediaUrl,
          publicId: '',
          width: 1200,
          height: 1200,
          format: 'jpg',
          bytes: 0,
        }
      : null,
    altText: post?.mediaAlt ?? '',
    linkedinImageUrn: null,
    uploadError: null,
  };
}

/**
 * Inspects file magic bytes to validate genuine JPEG, PNG, or WebP binaries.
 * Never trusts client-provided MIME type headers.
 */
export function detectImageMimeFromMagicBytes(
  buffer: Buffer,
): 'image/jpeg' | 'image/png' | 'image/webp' | null {
  if (!buffer || buffer.byteLength < 12) return null;

  // JPEG: FF D8 FF
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return 'image/jpeg';
  }

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a
  ) {
    return 'image/png';
  }

  // WebP: RIFF....WEBP
  if (
    buffer[0] === 0x52 &&
    buffer[1] === 0x49 &&
    buffer[2] === 0x46 &&
    buffer[3] === 0x46 &&
    buffer[8] === 0x57 &&
    buffer[9] === 0x45 &&
    buffer[10] === 0x42 &&
    buffer[11] === 0x50
  ) {
    return 'image/webp';
  }

  return null;
}

/**
 * Evaluates uploaded image dimensions and aspect ratio against LinkedIn best practices.
 */
export function evaluateImageDimensions(
  width: number,
  height: number,
): { warnings: string[]; aspectRatio: number; recommendedPreset: ImageAspectRatio } {
  const warnings: string[] = [];
  const safeW = Math.max(1, width);
  const safeH = Math.max(1, height);
  const ratio = Number((safeW / safeH).toFixed(2));

  if (safeW < LINKEDIN_IMAGE_UPLOAD_LIMITS.RECOMMENDED_MIN_PX) {
    warnings.push(
      `Resolution is ${safeW}x${safeH}px; recommend width of at least ${LINKEDIN_IMAGE_UPLOAD_LIMITS.RECOMMENDED_MIN_PX}px for crisp LinkedIn rendering.`,
    );
  }
  if (
    ratio < LINKEDIN_IMAGE_UPLOAD_LIMITS.ASPECT_RATIO_MIN ||
    ratio > LINKEDIN_IMAGE_UPLOAD_LIMITS.ASPECT_RATIO_MAX
  ) {
    warnings.push(
      `Unusual aspect ratio (${ratio}:1). LinkedIn crops extreme ratios in feed; prefer 1.91:1, 1:1, or 4:5.`,
    );
  }

  let recommendedPreset: ImageAspectRatio = '1:1';
  if (ratio >= 1.45) recommendedPreset = '1.91:1';
  else if (ratio <= 0.88) recommendedPreset = '4:5';

  return { warnings, aspectRatio: ratio, recommendedPreset };
}

/**
 * Enforces word limit (<= 6 words) on overlay text and character limit (<= 125 chars) on alt text.
 */
export function clampOverlayText(text: string): string {
  const words = text
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, LINKEDIN_IMAGE_UPLOAD_LIMITS.OVERLAY_TEXT_MAX_WORDS);
  return words.join(' ').slice(0, 80);
}

export function clampAltText(text: string): string {
  return text.trim().replace(/\s+/g, ' ').slice(0, LINKEDIN_IMAGE_UPLOAD_LIMITS.ALT_TEXT_MAX_CHARS);
}

/**
 * Formats a prompt variant tailored to a specific image generation tool while preserving constraints.
 */
export function formatPromptForTool(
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

/**
 * Strips EXIF / GPS / camera metadata via sharp and normalizes orientation cleanly.
 */
export async function sanitizeAndInspectImageBuffer(
  buffer: Buffer,
  detectedMime: 'image/jpeg' | 'image/png' | 'image/webp',
): Promise<{
  buffer: Buffer;
  width: number;
  height: number;
  format: string;
  bytes: number;
}> {
  let pipeline = sharp(buffer, { failOn: 'error' }).rotate(); // auto-orient and strip EXIF metadata

  if (detectedMime === 'image/jpeg') {
    pipeline = pipeline.jpeg({ quality: 90, mozjpeg: true });
  } else if (detectedMime === 'image/png') {
    pipeline = pipeline.png({ compressionLevel: 8 });
  } else {
    pipeline = pipeline.webp({ quality: 90 });
  }

  const { data, info } = await pipeline.toBuffer({ resolveWithObject: true });
  return {
    buffer: data,
    width: info.width,
    height: info.height,
    format: info.format,
    bytes: data.byteLength,
  };
}

function mapStyleDoc(doc: ImageStyleProfileDocument | null): ImageStyleProfileRecord {
  return {
    brandDescription: doc?.brandDescription || DEFAULT_IMAGE_STYLE_PROFILE.brandDescription,
    defaultAspectRatio: doc?.defaultAspectRatio || DEFAULT_IMAGE_STYLE_PROFILE.defaultAspectRatio,
    preferredStyles:
      Array.isArray(doc?.preferredStyles) && doc.preferredStyles.length > 0
        ? doc.preferredStyles
        : [...DEFAULT_IMAGE_STYLE_PROFILE.preferredStyles],
    forbiddenElements:
      Array.isArray(doc?.forbiddenElements) && doc.forbiddenElements.length > 0
        ? doc.forbiddenElements
        : [...DEFAULT_IMAGE_STYLE_PROFILE.forbiddenElements],
    colorPalette:
      Array.isArray(doc?.colorPalette) && doc.colorPalette.length > 0
        ? doc.colorPalette
        : [...DEFAULT_IMAGE_STYLE_PROFILE.colorPalette],
    updatedAt: doc?.updatedAt ? new Date(doc.updatedAt).toISOString() : new Date().toISOString(),
  };
}

export const linkedinImagesService = {
  async getStyleProfile(): Promise<ImageStyleProfileRecord> {
    if (!isDatabaseConfigured()) {
      return { ...memoryStyleProfile };
    }
    await connectDB();
    const doc = await ImageStyleProfileModel.findOne({
      singletonKey: 'linkedin-image-style',
    }).lean<ImageStyleProfileDocument | null>();
    return mapStyleDoc(doc);
  },

  async updateStyleProfile(
    patch: ImageStyleProfileUpdateInput,
  ): Promise<ImageStyleProfileRecord> {
    if (!isDatabaseConfigured()) {
      memoryStyleProfile = {
        ...memoryStyleProfile,
        ...patch,
        updatedAt: new Date().toISOString(),
      };
      return { ...memoryStyleProfile };
    }
    await connectDB();
    const doc = await ImageStyleProfileModel.findOneAndUpdate(
      { singletonKey: 'linkedin-image-style' },
      { $set: patch },
      { upsert: true, new: true },
    ).lean<ImageStyleProfileDocument>();
    return mapStyleDoc(doc);
  },

  /**
   * Generates 3 distinct LinkedIn image prompt concepts (abstract/minimal, illustrative scene,
   * data/diagram) tailored to the post, ImageStyleProfile, and optional CelebrationDay.imageHints.
   */
  async generateImagePrompts(
    postId: string,
    input: Partial<GenerateImagePromptsInput> = {},
  ): Promise<{
    post: LinkedinPostRecord;
    prompts: LinkedinImagePromptItem[];
    provider: string;
    modelName: string;
  }> {
    const post = await linkedinRepository.findPostById(postId);
    if (!post) {
      throw new AppError(ERROR_CODES.NOT_FOUND, 'LinkedIn post not found.', 404);
    }

    const styleProfile = await this.getStyleProfile();
    const targetAspect: ImageAspectRatio = input.aspectRatio ?? styleProfile.defaultAspectRatio;
    const targetTool: ImagePromptTool = input.tool ?? 'general';

    let celebrationHintsBlock = '';
    let extraAvoids: string[] = [];
    if (post.source?.kind === 'celebration' && post.source.refId) {
      const celDay = await celebrationRepository.findDayByKey(post.source.refId).catch(() => null);
      if (celDay) {
        celebrationHintsBlock = [
          `Celebration context: ${celDay.title} (${celDay.category})`,
          celDay.imageHints.motifs.length > 0
            ? `Preferred cultural/visual motifs: ${celDay.imageHints.motifs.join(', ')}`
            : '',
          `Mood: ${celDay.imageHints.mood}`,
          celDay.imageHints.avoid.length > 0
            ? `Strictly avoid: ${celDay.imageHints.avoid.join(', ')}`
            : '',
        ]
          .filter(Boolean)
          .join('\n');
        extraAvoids = celDay.imageHints.avoid;
      }
    }

    const combinedForbidden = Array.from(
      new Set([...styleProfile.forbiddenElements, ...extraAvoids]),
    );

    const promptText = [
      'Generate EXACTLY 3 distinct LinkedIn post image concepts for the post below:',
      '1. Concept 1 (abstract-minimal): Editorial geometric / abstract minimalism',
      '2. Concept 2 (illustrative-scene): Clean architectural or human-scale illustrative scene',
      '3. Concept 3 (data-diagram): Clean visual architecture or conceptual diagram (no garbled labels)',
      '',
      `Post title: ${post.title}`,
      `Post type: ${post.postType}`,
      `Post hook: ${post.hook || '(none)'}`,
      `Post body:\n${post.body.slice(0, 1200)}`,
      post.imageIdea ? `Initial image idea: ${post.imageIdea}` : '',
      input.instruction ? `Admin custom direction: ${input.instruction}` : '',
      '',
      'BRAND STYLE PROFILE:',
      styleProfile.brandDescription,
      `Color palette: ${styleProfile.colorPalette.join(', ')}`,
      `Preferred styles: ${styleProfile.preferredStyles.join('; ')}`,
      `Default aspect ratio: ${targetAspect}`,
      `FORBIDDEN ELEMENTS (never include): ${combinedForbidden.join('; ')}`,
      celebrationHintsBlock,
      '',
      'STRICT RULES:',
      '- Never ask the image generator to render paragraphs or small text inside the image.',
      '- overlayText must be <= 6 words (for optional manual Canva/Figma overlay, NOT baked into AI prompt).',
      '- altText must be an accessible, descriptive summary <= 125 characters.',
      '- Never depict religious deities, sacred idols, copyrighted logos, or text over national flags.',
      '- Return JSON: { "prompts": [{ "label", "conceptType", "aspectRatio", "prompt", "negativePrompt", "overlayText", "altText", "whyItFits" }] }.',
    ]
      .filter(Boolean)
      .join('\n');

    const nowIso = new Date().toISOString();
    let generatedPrompts: LinkedinImagePromptItem[] = [];
    let provider = 'fallback-template';
    let modelName = 'deterministic';

    try {
      const result = await generate({
        task: 'image-prompt',
        prompt: promptText,
        json: aiImagePromptsSchema,
      });

      if (result.data && result.data.prompts.length > 0) {
        provider = result.provider;
        modelName = result.modelName;
        generatedPrompts = result.data.prompts.slice(0, 3).map((item) => {
          const ar = item.aspectRatio || targetAspect;
          return {
            label: item.label.slice(0, 100),
            tool: targetTool,
            aspectRatio: ar,
            prompt: formatPromptForTool(item.prompt, targetTool, ar),
            negativePrompt:
              item.negativePrompt ||
              `text, letters, watermark, logo, ${combinedForbidden.slice(0, 4).join(', ')}`,
            overlayText: clampOverlayText(item.overlayText),
            altText: clampAltText(item.altText || `${post.title} visual illustration`),
            whyItFits: item.whyItFits.slice(0, 260),
            createdAt: nowIso,
          };
        });
      }
    } catch (err) {
      logger.warn('AI image-prompt generation fell back to brand template', {
        postId,
        error: err instanceof Error ? err.message : String(err),
      });
    }

    // Deterministic brand-safe fallback if all AI providers are unconfigured or rate-limited
    if (generatedPrompts.length === 0) {
      const negativeBase = combinedForbidden.slice(0, 5).join(', ');
      const fallbackSpecs: Array<{
        label: string;
        prompt: string;
        overlay: string;
        why: string;
      }> = [
        {
          label: 'Abstract Minimal',
          prompt: `Minimalist geometric composition representing "${post.title}", deep navy background (#050A14), refined teal (#14B8A6) and sky blue (#0EA5E9) directional light paths, crisp glassmorphism depth, studio lighting, zero text`,
          overlay: clampOverlayText(post.title),
          why: 'High contrast and unmistakable brand consistency in fast-scrolling LinkedIn feeds.',
        },
        {
          label: 'Illustrative Editorial Scene',
          prompt: `Clean modern architectural editorial illustration inspired by "${post.title}", dark slate workspace atmosphere with subtle teal accent glow, isometric precision, uncluttered focal subject, no letters or logos`,
          overlay: clampOverlayText(post.hook || post.title),
          why: 'Adds warm storytelling context while preserving senior engineering polish.',
        },
        {
          label: 'Conceptual System Diagram',
          prompt: `Structured minimalist node-and-flow architecture visual symbolizing "${post.title}", luminous sky and teal signal lines across a deep midnight navy grid (#050A14), abstract geometric blocks without any text labels`,
          overlay: clampOverlayText('Architecture Breakdown'),
          why: 'Signals technical depth immediately for engineering leaders and hiring managers.',
        },
      ];

      generatedPrompts = fallbackSpecs.map((spec) => ({
        label: spec.label,
        tool: targetTool,
        aspectRatio: targetAspect,
        prompt: formatPromptForTool(spec.prompt, targetTool, targetAspect),
        negativePrompt: `text, typography, watermark, ${negativeBase}`,
        overlayText: spec.overlay,
        altText: clampAltText(`${spec.label} graphic illustrating ${post.title}`),
        whyItFits: spec.why,
        createdAt: nowIso,
      }));
    }

    const currentImage = createDefaultPostImageState(post);
    const nextStatus: LinkedinImageStatus =
      currentImage.asset && currentImage.status === 'attached'
        ? 'attached'
        : 'prompt_ready';

    const nextImage: LinkedinPostImageState = {
      ...currentImage,
      status: nextStatus,
      prompts: generatedPrompts,
      selectedPromptIndex: 0,
      altText: currentImage.altText || generatedPrompts[0]?.altText || '',
      uploadError: null,
    };

    const updated = await linkedinRepository.updatePost(post.id, {
      image: nextImage,
      imageIdea: generatedPrompts[0]?.prompt.slice(0, 380) || post.imageIdea,
    });

    return {
      post: updated ?? { ...post, image: nextImage },
      prompts: generatedPrompts,
      provider,
      modelName,
    };
  },

  /**
   * Validates magic bytes + size (<=5MB), strips EXIF metadata via sharp, uploads to Cloudinary
   * (`linkedin/posts/{year}/{month}`), registers a tagged Media Library record, and attaches to post.
   */
  async uploadPostImage(params: {
    postId: string;
    buffer: Buffer;
    altText: string;
    originalName?: string;
  }): Promise<{
    post: LinkedinPostRecord;
    asset: LinkedinImageAsset;
    warnings: string[];
  }> {
    const post = await linkedinRepository.findPostById(params.postId);
    if (!post) {
      throw new AppError(ERROR_CODES.NOT_FOUND, 'LinkedIn post not found.', 404);
    }

    const providedAlt = clampAltText(params.altText);
    const cleanedFileName = (params.originalName ?? '')
      .replace(/\.[^/.]+$/, '')
      .replace(/[-_]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    const candidates = [
      providedAlt,
      clampAltText(post.image?.altText ?? ''),
      clampAltText(post.mediaAlt ?? ''),
      clampAltText(cleanedFileName),
      clampAltText(post.title ?? ''),
      'LinkedIn post visual',
    ];
    const cleanAlt = candidates.find((candidate) => candidate.length >= 4) ?? 'LinkedIn post visual';

    if (!params.buffer || params.buffer.byteLength === 0) {
      throw new AppError(ERROR_CODES.VALIDATION_ERROR, 'Image file is empty.', 400);
    }

    if (params.buffer.byteLength > LINKEDIN_IMAGE_UPLOAD_LIMITS.MAX_BYTES) {
      throw new AppError(
        ERROR_CODES.UPLOAD_ERROR,
        'Image exceeds LinkedIn 5 MB upload limit. Please compress or resize before uploading.',
        400,
      );
    }

    const detectedMime = detectImageMimeFromMagicBytes(params.buffer);
    if (!detectedMime) {
      throw new AppError(
        ERROR_CODES.UPLOAD_ERROR,
        'Unsupported or invalid image binary. Only genuine JPG, PNG, and WebP files are accepted.',
        400,
      );
    }

    const sanitized = await sanitizeAndInspectImageBuffer(params.buffer, detectedMime);
    const dimCheck = evaluateImageDimensions(sanitized.width, sanitized.height);

    const now = new Date();
    const year = now.getUTCFullYear();
    const month = now.getUTCMonth() + 1;
    const tags = ['linkedin', 'linkedin-post', `post:${post.id}`];

    let asset: LinkedinImageAsset;
    if (isCloudinaryConfigured()) {
      const uploaded = await uploadLinkedinPostImageBuffer(sanitized.buffer, year, month, tags);
      asset = {
        url: uploaded.url,
        publicId: uploaded.publicId,
        width: uploaded.width ?? sanitized.width,
        height: uploaded.height ?? sanitized.height,
        format: uploaded.format || sanitized.format,
        bytes: uploaded.bytes || sanitized.bytes,
      };

      // Also register in Media Library tagged with the post ID
      if (isDatabaseConfigured()) {
        await connectDB();
        await MediaAssetModel.create({
          publicId: asset.publicId,
          url: asset.url,
          folder: `linkedin/posts/${year}/${String(month).padStart(2, '0')}`,
          resourceType: 'image',
          format: asset.format,
          bytes: asset.bytes,
          width: asset.width,
          height: asset.height,
          alt: cleanAlt,
          tags,
        }).catch((err) => {
          logger.warn('Failed to index LinkedIn image in MediaAssetModel', { error: err });
        });
      }
    } else {
      // Safe preview fallback when Cloudinary credentials are not set locally
      const b64 = sanitized.buffer.toString('base64');
      asset = {
        url: `data:${detectedMime};base64,${b64}`,
        publicId: `local/linkedin/posts/${year}/${String(month).padStart(2, '0')}/${post.id}`,
        width: sanitized.width,
        height: sanitized.height,
        format: sanitized.format,
        bytes: sanitized.bytes,
      };
    }

    const current = createDefaultPostImageState(post);
    const nextImage: LinkedinPostImageState = {
      ...current,
      status: 'attached',
      asset,
      altText: cleanAlt,
      linkedinImageUrn: null,
      uploadError: null,
    };

    const updated = await linkedinRepository.updatePost(post.id, {
      image: nextImage,
      mediaUrl: asset.url.startsWith('http') ? asset.url : post.mediaUrl,
      mediaAlt: cleanAlt,
    });

    return {
      post: updated ?? { ...post, image: nextImage },
      asset,
      warnings: dimCheck.warnings,
    };
  },

  async patchPostImage(
    postId: string,
    patch: PatchPostImageInput,
  ): Promise<LinkedinPostRecord> {
    const post = await linkedinRepository.findPostById(postId);
    if (!post) {
      throw new AppError(ERROR_CODES.NOT_FOUND, 'LinkedIn post not found.', 404);
    }

    const current = createDefaultPostImageState(post);
    const nextImage: LinkedinPostImageState = {
      ...current,
      required: patch.required !== undefined ? patch.required : current.required,
      selectedPromptIndex:
        patch.selectedPromptIndex !== undefined
          ? Math.min(Math.max(0, patch.selectedPromptIndex), Math.max(0, current.prompts.length - 1))
          : current.selectedPromptIndex,
      altText: patch.altText !== undefined ? clampAltText(patch.altText) : current.altText,
    };

    const updated = await linkedinRepository.updatePost(post.id, {
      image: nextImage,
      ...(patch.altText !== undefined ? { mediaAlt: nextImage.altText } : {}),
    });

    return updated ?? { ...post, image: nextImage };
  },

  async removePostImage(postId: string): Promise<LinkedinPostRecord> {
    const post = await linkedinRepository.findPostById(postId);
    if (!post) {
      throw new AppError(ERROR_CODES.NOT_FOUND, 'LinkedIn post not found.', 404);
    }

    const current = createDefaultPostImageState(post);
    const nextStatus: LinkedinImageStatus = current.prompts.length > 0 ? 'prompt_ready' : 'none';
    const nextImage: LinkedinPostImageState = {
      ...current,
      status: nextStatus,
      asset: null,
      linkedinImageUrn: null,
      uploadError: null,
    };

    const updated = await linkedinRepository.updatePost(post.id, {
      image: nextImage,
      mediaUrl: '',
      mediaAlt: '',
      media: [],
    });

    return updated ?? { ...post, image: nextImage };
  },

  /**
   * Lists upcoming scheduled / drafted LinkedIn posts sorted by scheduledDate for the Image Worklist.
   */
  async getImageWorklist(query: Partial<ImageWorklistQueryInput> = {}): Promise<{
    items: ImageWorklistItem[];
    summary: {
      total: number;
      needsImage: number;
      promptReady: number;
      attached: number;
      failed: number;
      urgentMissing: number;
    };
    days: number;
  }> {
    const days = query.days ?? 14;
    const statusFilter = query.status ?? 'all';
    const [posts, settings] = await Promise.all([
      linkedinRepository.listPosts(),
      linkedinSchedulerRepository.getSettings(),
    ]);

    const todayKey = getTodayInTimezone(new Date(), settings.timezone);
    const upcomingStatuses = new Set(['draft', 'auto_draft', 'approved', 'scheduled', 'blocked', 'failed']);

    const mapped: ImageWorklistItem[] = [];
    for (const post of posts) {
      if (!upcomingStatuses.has(post.status)) continue;
      const daysUntil = post.scheduledDate ? diffDateKeys(post.scheduledDate, todayKey) : null;
      if (daysUntil !== null && (daysUntil < -3 || daysUntil > days)) {
        continue;
      }
      const image = createDefaultPostImageState(post);
      mapped.push({
        postId: post.id,
        title: post.title,
        postType: post.postType,
        status: post.status,
        scheduledDate: post.scheduledDate,
        daysUntil,
        autopilot: post.autopilot,
        image,
      });
    }

    mapped.sort((a, b) => {
      const aDate = a.scheduledDate ?? '9999-12-31';
      const bDate = b.scheduledDate ?? '9999-12-31';
      return aDate.localeCompare(bDate);
    });

    const summary = {
      total: mapped.length,
      needsImage: mapped.filter((i) => i.image.status === 'none').length,
      promptReady: mapped.filter((i) => i.image.status === 'prompt_ready').length,
      attached: mapped.filter((i) => i.image.status === 'attached' || i.image.status === 'uploaded').length,
      failed: mapped.filter((i) => i.image.status === 'failed').length,
      urgentMissing: mapped.filter(
        (i) =>
          i.image.required &&
          i.image.status !== 'attached' &&
          i.image.status !== 'uploaded' &&
          i.daysUntil !== null &&
          i.daysUntil <= 3,
      ).length,
    };

    const filtered = mapped.filter((item) => {
      if (statusFilter === 'all') return true;
      if (statusFilter === 'needs_attention') {
        return item.image.status !== 'attached' && item.image.status !== 'uploaded';
      }
      return item.image.status === statusFilter;
    });

    return { items: filtered, summary, days };
  },

  /**
   * Sends 3-day and 1-day missing-image notifications for upcoming posts that require an image
   * without one attached yet. Called from daily cron housekeeping.
   */
  async sendUpcomingMissingImageAlerts(): Promise<{ alertsSent: number; items: string[] }> {
    const worklist = await this.getImageWorklist({ days: 4, status: 'needs_attention' });
    let alertsSent = 0;
    const items: string[] = [];

    for (const item of worklist.items) {
      if (!item.image.required) continue;
      if (item.daysUntil !== 3 && item.daysUntil !== 1 && item.daysUntil !== 0) continue;

      const urgency = item.daysUntil <= 1 ? 'error' : 'warning';
      const label =
        item.daysUntil === 0
          ? 'scheduled today'
          : item.daysUntil === 1
            ? 'scheduled tomorrow'
            : 'scheduled in 3 days';

      await notificationRepository
        .create({
          type: 'cron',
          severity: urgency,
          title: `Missing LinkedIn image (${label}): ${item.title.slice(0, 60)}`,
          message: `Post "${item.title}" (${item.scheduledDate}) requires an image before publishing. Open Image Worklist to copy the prompt and attach.`,
          href: `${ADMIN_ROUTES.LINKEDIN_IMAGES}?postId=${encodeURIComponent(item.postId)}`,
        })
        .catch(() => undefined);

      alertsSent += 1;
      items.push(`${item.title} (${item.scheduledDate})`);
    }

    return { alertsSent, items };
  },
};
