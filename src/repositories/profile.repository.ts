import { DEFAULT_PROFILE_DATA as PROFILE_SUMMARY_DEFAULTS } from '@/constants/profile';
import { connectDB } from '@/lib/db';
import {
  DEFAULT_PROFILE_DATA,
  ProfileModel,
  type ProfileDocument,
} from '@/models/profile.model';
import { ResumeDownloadModel } from '@/models/resume-download.model';
import type { ProfileData } from '@/types/profile';

export interface ProfileSummary {
  fullName: string;
  title: string;
  headline: string;
  email: string;
  location: string;
  availability: string;
}

export const profileRepository = {
  async getProfile(): Promise<ProfileSummary> {
    return {
      fullName: PROFILE_SUMMARY_DEFAULTS.fullName,
      title: PROFILE_SUMMARY_DEFAULTS.title,
      headline: PROFILE_SUMMARY_DEFAULTS.headline,
      email: PROFILE_SUMMARY_DEFAULTS.email,
      location: PROFILE_SUMMARY_DEFAULTS.location,
      availability: PROFILE_SUMMARY_DEFAULTS.availability,
    };
  },

  async getOrCreate(): Promise<ProfileDocument> {
    await connectDB();
    const existing = await ProfileModel.findOne({ singletonKey: 'profile' }).lean<ProfileDocument>();
    if (existing) return existing;
    const created = await ProfileModel.create({
      singletonKey: 'profile',
      ...DEFAULT_PROFILE_DATA,
    });
    return created.toObject() as ProfileDocument;
  },

  async update(payload: Partial<ProfileData>): Promise<ProfileDocument> {
    await connectDB();
    const updated = await ProfileModel.findOneAndUpdate(
      { singletonKey: 'profile' },
      { $set: payload },
      { new: true, upsert: true, setDefaultsOnInsert: true },
    ).lean<ProfileDocument>();
    if (!updated) {
      return this.getOrCreate();
    }
    return updated;
  },

  async recordResumeDownload(input: { referrerHost: string | null; source: string }): Promise<void> {
    await connectDB();
    await Promise.all([
      ResumeDownloadModel.create({
        referrerHost: input.referrerHost ?? 'direct',
        source: input.source,
        downloadedAt: new Date(),
      }),
      ProfileModel.updateOne(
        { singletonKey: 'profile' },
        { $inc: { resumeDownloadsCount: 1 } },
        { upsert: true },
      ),
    ]);
  },
};
