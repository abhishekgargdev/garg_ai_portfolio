import type { z } from 'zod';
import type {
  ImageAspectRatio,
  ImagePromptTool,
  LinkedinImageStatus,
} from '@/constants/linkedin-images';
import type {
  generateImagePromptsRequestSchema,
  imageStyleProfileUpdateSchema,
  imageWorklistQuerySchema,
  patchPostImageSchema,
} from '@/lib/validators/linkedin-images';

export type GenerateImagePromptsInput = z.infer<typeof generateImagePromptsRequestSchema>;
export type PatchPostImageInput = z.infer<typeof patchPostImageSchema>;
export type ImageWorklistQueryInput = z.infer<typeof imageWorklistQuerySchema>;
export type ImageStyleProfileUpdateInput = z.infer<typeof imageStyleProfileUpdateSchema>;

export interface LinkedinImagePromptItem {
  label: string;
  tool: ImagePromptTool;
  aspectRatio: ImageAspectRatio;
  prompt: string;
  negativePrompt: string;
  overlayText: string;
  altText: string;
  whyItFits: string;
  createdAt: string;
}

export interface LinkedinImageAsset {
  url: string;
  publicId: string;
  width: number;
  height: number;
  format: string;
  bytes: number;
}

export interface LinkedinPostImageState {
  required: boolean;
  status: LinkedinImageStatus;
  prompts: LinkedinImagePromptItem[];
  selectedPromptIndex: number;
  asset: LinkedinImageAsset | null;
  altText: string;
  linkedinImageUrn: string | null;
  uploadError: string | null;
}

export interface ImageStyleProfileRecord {
  brandDescription: string;
  defaultAspectRatio: ImageAspectRatio;
  preferredStyles: string[];
  forbiddenElements: string[];
  colorPalette: string[];
  updatedAt: string;
}

export interface ImageWorklistItem {
  postId: string;
  title: string;
  postType: string;
  status: string;
  scheduledDate: string | null;
  daysUntil: number | null;
  autopilot: boolean;
  image: LinkedinPostImageState;
}

export interface ImageWorklistResponse {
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
}
