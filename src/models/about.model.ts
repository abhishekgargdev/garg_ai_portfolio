import mongoose, { Schema, type Model } from 'mongoose';
import { ABOUT_STRENGTH_ICON_KEYS } from '@/constants/about';
import aboutSample from '@/data/samples/about.json';
import type { AboutData, AboutHighlight, AboutImage, AboutStrength } from '@/types/about';

export const DEFAULT_ABOUT_DATA: AboutData = aboutSample as AboutData;

export interface AboutDocument extends AboutData {
  _id: mongoose.Types.ObjectId;
  singletonKey: 'about';
  createdAt: Date;
  updatedAt: Date;
}

const highlightSubSchema = new Schema<AboutHighlight>(
  {
    label: { type: String, required: true, trim: true },
    value: { type: Number, required: true, min: 0 },
    suffix: { type: String, default: '', trim: true },
  },
  { _id: false },
);

const strengthSubSchema = new Schema<AboutStrength>(
  {
    title: { type: String, required: true, trim: true },
    description: { type: String, required: true, trim: true },
    icon: {
      type: String,
      enum: [...ABOUT_STRENGTH_ICON_KEYS],
      default: 'code',
    },
  },
  { _id: false },
);

const imageSubSchema = new Schema<AboutImage>(
  {
    url: { type: String, required: true, trim: true },
    publicId: { type: String, default: '', trim: true },
    alt: { type: String, required: true, trim: true },
  },
  { _id: false },
);

const aboutSchema = new Schema<AboutDocument>(
  {
    singletonKey: {
      type: String,
      default: 'about',
      unique: true,
      immutable: true,
    },
    summary: {
      type: String,
      default: DEFAULT_ABOUT_DATA.summary,
      trim: true,
    },
    highlights: {
      type: [highlightSubSchema],
      default: () => DEFAULT_ABOUT_DATA.highlights.map((item) => ({ ...item })),
    },
    strengths: {
      type: [strengthSubSchema],
      default: () => DEFAULT_ABOUT_DATA.strengths.map((item) => ({ ...item })),
    },
    currentFocus: {
      type: [String],
      default: () => [...DEFAULT_ABOUT_DATA.currentFocus],
    },
    location: {
      type: String,
      default: DEFAULT_ABOUT_DATA.location,
      trim: true,
    },
    languages: {
      type: [String],
      default: () => [...DEFAULT_ABOUT_DATA.languages],
    },
    image: {
      type: imageSubSchema,
      required: false,
    },
    funFacts: {
      type: [String],
      default: () => [...DEFAULT_ABOUT_DATA.funFacts],
    },
  },
  {
    timestamps: true,
    versionKey: false,
  },
);

export const AboutModel: Model<AboutDocument> =
  (mongoose.models.About as Model<AboutDocument>) ||
  mongoose.model<AboutDocument>('About', aboutSchema);
