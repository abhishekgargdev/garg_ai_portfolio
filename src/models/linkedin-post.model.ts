import mongoose, { Schema, type Document, type Model } from 'mongoose';
import {
  LINKEDIN_CTA_STYLES,
  LINKEDIN_POST_LANGUAGES,
  LINKEDIN_POST_LENGTHS,
  LINKEDIN_POST_SOURCE_KINDS,
  LINKEDIN_POST_STATUSES,
  LINKEDIN_POST_TONES,
  LINKEDIN_POST_TYPES,
  LINKEDIN_SCHEDULER_DEFAULTS,
  type LinkedinCtaStyle,
  type LinkedinPostLanguage,
  type LinkedinPostLength,
  type LinkedinPostSourceKind,
  type LinkedinPostStatus,
  type LinkedinPostTone,
  type LinkedinPostType,
} from '@/constants/linkedin';
import {
  IMAGE_ASPECT_RATIOS,
  IMAGE_PROMPT_TOOLS,
  LINKEDIN_IMAGE_STATUSES,
  type ImageAspectRatio,
  type ImagePromptTool,
  type LinkedinImageStatus,
} from '@/constants/linkedin-images';

export interface LinkedinPostMediaRef {
  assetId: string;
  url: string;
  alt: string;
}

export interface LinkedinPostSourceMeta {
  kind: LinkedinPostSourceKind;
  refId: string | null;
}

export interface LinkedinPostGenerationMeta {
  provider: string | null;
  model: string | null;
  promptVersion: string | null;
  inputs: Record<string, unknown> | null;
}

export interface LinkedinPostResults {
  impressions: number;
  reactions: number;
  comments: number;
  reposts: number;
}

export interface LinkedinPostDocument extends Document {
  _id: mongoose.Types.ObjectId;
  title: string;
  hook: string;
  body: string;
  hashtags: string[];
  imageIdea: string;
  postType: LinkedinPostType;
  tone: LinkedinPostTone;
  length: LinkedinPostLength;
  language: LinkedinPostLanguage;
  ctaStyle: LinkedinCtaStyle;
  status: LinkedinPostStatus;
  approved: boolean;
  approvedAt?: Date | null;
  approvedBy?: string | null;
  autopilot: boolean;
  verifiedSources: boolean;
  scheduledDate?: string | null; // YYYY-MM-DD in configured timezone
  preferredTime?: string | null; // optional informational label e.g. "09:00 AM IST"
  scheduledFor?: Date | null;
  postedAt?: Date | null;
  publishedAt?: Date | null;
  postedUrl?: string | null;
  linkedinUrl?: string | null;
  linkedinPostUrn?: string | null;
  linkedinUrn?: string | null;
  attempts: number;
  lastError?: string | null;
  error?: string | null;
  graceDays: number;
  mediaUrl: string;
  mediaAlt: string;
  media: LinkedinPostMediaRef[];
  image?: {
    required: boolean;
    status: LinkedinImageStatus;
    prompts: Array<{
      label: string;
      tool: ImagePromptTool;
      aspectRatio: ImageAspectRatio;
      prompt: string;
      negativePrompt: string;
      overlayText: string;
      altText: string;
      whyItFits: string;
      createdAt: Date;
    }>;
    selectedPromptIndex: number;
    asset?: {
      url: string;
      publicId: string;
      width: number;
      height: number;
      format: string;
      bytes: number;
    } | null;
    altText: string;
    linkedinImageUrn?: string | null;
    uploadError?: string | null;
  };
  linkUrl: string;
  linkTitle: string;
  linkDescription: string;
  source: LinkedinPostSourceMeta;
  sourceIdeaId?: string | null;
  targetCompanyId?: string | null;
  articleId?: string | null;
  planRuleId?: string | null;
  idempotencyKey?: string | null;
  createdReason?: string;
  generationMeta?: LinkedinPostGenerationMeta | null;
  notes: string;
  suggestedMentions: string[];
  impressions: number;
  reactions: number;
  comments: number;
  results: LinkedinPostResults;
  createdAt: Date;
  updatedAt: Date;
}

const mediaRefSchema = new Schema<LinkedinPostMediaRef>(
  {
    assetId: { type: String, default: '', maxlength: 120 },
    url: { type: String, required: true, maxlength: 1000 },
    alt: { type: String, default: '', maxlength: 240 },
  },
  { _id: false },
);

const sourceSchema = new Schema<LinkedinPostSourceMeta>(
  {
    kind: { type: String, enum: LINKEDIN_POST_SOURCE_KINDS, default: 'manual' },
    refId: { type: String, default: null, maxlength: 120 },
  },
  { _id: false },
);

const generationMetaSchema = new Schema<LinkedinPostGenerationMeta>(
  {
    provider: { type: String, default: null, maxlength: 80 },
    model: { type: String, default: null, maxlength: 120 },
    promptVersion: { type: String, default: null, maxlength: 60 },
    inputs: { type: Schema.Types.Mixed, default: null },
  },
  { _id: false },
);

const resultsSchema = new Schema<LinkedinPostResults>(
  {
    impressions: { type: Number, default: 0, min: 0 },
    reactions: { type: Number, default: 0, min: 0 },
    comments: { type: Number, default: 0, min: 0 },
    reposts: { type: Number, default: 0, min: 0 },
  },
  { _id: false },
);

const linkedinPostSchema = new Schema<LinkedinPostDocument>(
  {
    title: { type: String, required: true, trim: true, maxlength: 160 },
    hook: { type: String, default: '', trim: true, maxlength: 320 },
    body: { type: String, required: true, maxlength: 3000 },
    hashtags: { type: [String], default: [] },
    imageIdea: { type: String, default: '', maxlength: 400 },
    postType: { type: String, enum: LINKEDIN_POST_TYPES, default: 'insight' },
    tone: { type: String, enum: LINKEDIN_POST_TONES, default: 'professional' },
    length: { type: String, enum: LINKEDIN_POST_LENGTHS, default: 'medium' },
    language: { type: String, enum: LINKEDIN_POST_LANGUAGES, default: 'English' },
    ctaStyle: { type: String, enum: LINKEDIN_CTA_STYLES, default: 'question' },
    status: {
      type: String,
      enum: LINKEDIN_POST_STATUSES,
      default: 'draft',
      index: true,
    },
    approved: { type: Boolean, default: false, index: true },
    approvedAt: { type: Date, default: null },
    approvedBy: { type: String, default: null, maxlength: 160 },
    autopilot: { type: Boolean, default: false },
    verifiedSources: { type: Boolean, default: false },
    scheduledDate: { type: String, default: null, maxlength: 10, index: true },
    preferredTime: { type: String, default: null, maxlength: 40 },
    scheduledFor: { type: Date, default: null, index: true },
    postedAt: { type: Date, default: null },
    publishedAt: { type: Date, default: null },
    postedUrl: { type: String, default: null, maxlength: 1000 },
    linkedinUrl: { type: String, default: null, maxlength: 1000 },
    linkedinPostUrn: { type: String, default: null, maxlength: 200 },
    linkedinUrn: { type: String, default: null, maxlength: 200 },
    attempts: { type: Number, default: 0, min: 0 },
    lastError: { type: String, default: null, maxlength: 600 },
    error: { type: String, default: null, maxlength: 600 },
    graceDays: { type: Number, default: LINKEDIN_SCHEDULER_DEFAULTS.GRACE_DAYS, min: 0, max: 30 },
    mediaUrl: { type: String, default: '', maxlength: 1000 },
    mediaAlt: { type: String, default: '', maxlength: 240 },
    media: { type: [mediaRefSchema], default: [] },
    image: {
      type: new Schema(
        {
          required: { type: Boolean, default: false },
          status: { type: String, enum: LINKEDIN_IMAGE_STATUSES, default: 'none' },
          prompts: {
            type: [
              new Schema(
                {
                  label: { type: String, required: true, maxlength: 100 },
                  tool: { type: String, enum: IMAGE_PROMPT_TOOLS, default: 'general' },
                  aspectRatio: { type: String, enum: IMAGE_ASPECT_RATIOS, default: '1:1' },
                  prompt: { type: String, required: true, maxlength: 2000 },
                  negativePrompt: { type: String, default: '', maxlength: 800 },
                  overlayText: { type: String, default: '', maxlength: 80 },
                  altText: { type: String, default: '', maxlength: 125 },
                  whyItFits: { type: String, default: '', maxlength: 300 },
                  createdAt: { type: Date, default: () => new Date() },
                },
                { _id: false },
              ),
            ],
            default: [],
          },
          selectedPromptIndex: { type: Number, default: 0, min: 0 },
          asset: {
            type: new Schema(
              {
                url: { type: String, required: true, maxlength: 1000 },
                publicId: { type: String, required: true, maxlength: 300 },
                width: { type: Number, required: true },
                height: { type: Number, required: true },
                format: { type: String, required: true, maxlength: 20 },
                bytes: { type: Number, required: true },
              },
              { _id: false },
            ),
            default: null,
          },
          altText: { type: String, default: '', maxlength: 125 },
          linkedinImageUrn: { type: String, default: null, maxlength: 240 },
          uploadError: { type: String, default: null, maxlength: 500 },
        },
        { _id: false },
      ),
      default: () => ({
        required: false,
        status: 'none',
        prompts: [],
        selectedPromptIndex: 0,
        asset: null,
        altText: '',
        linkedinImageUrn: null,
        uploadError: null,
      }),
    },
    linkUrl: { type: String, default: '', maxlength: 1000 },
    linkTitle: { type: String, default: '', maxlength: 180 },
    linkDescription: { type: String, default: '', maxlength: 320 },
    source: { type: sourceSchema, default: () => ({ kind: 'manual', refId: null }) },
    sourceIdeaId: { type: String, default: null },
    targetCompanyId: { type: String, default: null },
    articleId: { type: String, default: null },
    planRuleId: { type: String, default: null, index: true },
    idempotencyKey: { type: String, default: null, maxlength: 160 },
    createdReason: { type: String, default: '', maxlength: 300 },
    generationMeta: { type: generationMetaSchema, default: null },
    notes: { type: String, default: '', maxlength: 2000 },
    suggestedMentions: { type: [String], default: [] },
    impressions: { type: Number, default: 0, min: 0 },
    reactions: { type: Number, default: 0, min: 0 },
    comments: { type: Number, default: 0, min: 0 },
    results: {
      type: resultsSchema,
      default: () => ({ impressions: 0, reactions: 0, comments: 0, reposts: 0 }),
    },
  },
  {
    collection: 'linkedin_posts',
    timestamps: true,
  },
);

linkedinPostSchema.index({ status: 1, scheduledDate: 1 });
linkedinPostSchema.index({ status: 1, scheduledFor: 1 });
linkedinPostSchema.index({ publishedAt: -1 });
linkedinPostSchema.index({ createdAt: -1 });
linkedinPostSchema.index(
  { idempotencyKey: 1 },
  { unique: true, partialFilterExpression: { idempotencyKey: { $type: 'string' } } },
);

export const LinkedinPostModel: Model<LinkedinPostDocument> =
  (mongoose.models.LinkedinPost as Model<LinkedinPostDocument>) ||
  mongoose.model<LinkedinPostDocument>('LinkedinPost', linkedinPostSchema);

export type LinkedInPostDocument = LinkedinPostDocument;
export const LinkedInPostModel = LinkedinPostModel;
