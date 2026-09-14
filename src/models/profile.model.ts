import mongoose, { Schema, type Model } from 'mongoose';
import { HERO_SOCIAL_PLATFORMS, ORBIT_TECH_ICON_KEYS } from '@/constants/hero';
import profileSample from '@/data/samples/profile.json';
import type {
  OrbitTech,
  ProfileAvailability,
  ProfileCta,
  ProfileData,
  ProfileImage,
  ProfileResume,
  ProfileSocial,
} from '@/types/profile';

export const DEFAULT_PROFILE_DATA: ProfileData = profileSample as ProfileData;

export interface ProfileDocument extends ProfileData {
  _id: mongoose.Types.ObjectId;
  singletonKey: 'profile';
  resumeDownloadsCount: number;
  createdAt: Date;
  updatedAt: Date;
}

const profileImageSubSchema = new Schema<ProfileImage>(
  {
    url: { type: String, required: true, trim: true },
    publicId: { type: String, default: '', trim: true },
    alt: { type: String, required: true, trim: true },
  },
  { _id: false },
);

const profileResumeSubSchema = new Schema<ProfileResume>(
  {
    url: { type: String, default: '', trim: true },
    publicId: { type: String, default: '', trim: true },
    enabled: { type: Boolean, default: true },
  },
  { _id: false },
);

const profileSocialSubSchema = new Schema<ProfileSocial>(
  {
    platform: {
      type: String,
      enum: [...HERO_SOCIAL_PLATFORMS],
      required: true,
    },
    url: { type: String, required: true, trim: true },
    icon: { type: String, required: true, trim: true },
  },
  { _id: false },
);

const orbitTechSubSchema = new Schema<OrbitTech>(
  {
    name: { type: String, required: true, trim: true },
    iconKey: {
      type: String,
      enum: [...ORBIT_TECH_ICON_KEYS],
      required: true,
    },
    color: { type: String, required: true, trim: true },
  },
  { _id: false },
);

const availabilitySubSchema = new Schema<ProfileAvailability>(
  {
    status: { type: String, enum: ['open', 'busy'], default: 'open' },
    label: { type: String, required: true, trim: true },
  },
  { _id: false },
);

const ctaSubSchema = new Schema<ProfileCta>(
  {
    label: { type: String, required: true, trim: true },
    href: { type: String, required: true, trim: true },
  },
  { _id: false },
);

const profileSchema = new Schema<ProfileDocument>(
  {
    singletonKey: {
      type: String,
      default: 'profile',
      unique: true,
      immutable: true,
    },
    fullName: {
      type: String,
      default: DEFAULT_PROFILE_DATA.fullName,
      trim: true,
    },
    headline: {
      type: String,
      default: DEFAULT_PROFILE_DATA.headline,
      trim: true,
    },
    roles: {
      type: [String],
      default: () => [...DEFAULT_PROFILE_DATA.roles],
    },
    typewriterLines: {
      type: [String],
      default: () => [...DEFAULT_PROFILE_DATA.typewriterLines],
    },
    profileImage: {
      type: profileImageSubSchema,
      default: () => ({ ...DEFAULT_PROFILE_DATA.profileImage }),
    },
    resume: {
      type: profileResumeSubSchema,
      default: () => ({ ...DEFAULT_PROFILE_DATA.resume }),
    },
    socials: {
      type: [profileSocialSubSchema],
      default: () => DEFAULT_PROFILE_DATA.socials.map((item) => ({ ...item })),
    },
    orbitTech: {
      type: [orbitTechSubSchema],
      default: () => DEFAULT_PROFILE_DATA.orbitTech.map((item) => ({ ...item })),
    },
    availability: {
      type: availabilitySubSchema,
      default: () => ({ ...DEFAULT_PROFILE_DATA.availability }),
    },
    ctaPrimary: {
      type: ctaSubSchema,
      default: () => ({ ...DEFAULT_PROFILE_DATA.ctaPrimary }),
    },
    ctaSecondary: {
      type: ctaSubSchema,
      default: () => ({ ...DEFAULT_PROFILE_DATA.ctaSecondary }),
    },
    resumeDownloadsCount: {
      type: Number,
      default: 0,
      min: 0,
    },
  },
  {
    timestamps: true,
    versionKey: false,
  },
);

export const ProfileModel: Model<ProfileDocument> =
  (mongoose.models.Profile as Model<ProfileDocument>) ||
  mongoose.model<ProfileDocument>('Profile', profileSchema);
