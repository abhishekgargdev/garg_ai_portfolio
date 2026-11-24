import { connectDB } from '@/lib/db';
import { DEFAULT_AI_ROUTING } from '@/constants/ai';
import { SettingsModel, type SettingsDocument } from '@/models';

export const settingsRepository = {
  async getOrCreate(): Promise<SettingsDocument> {
    await connectDB();
    let doc = await SettingsModel.findOne({ singletonKey: 'global' }).lean<SettingsDocument>();
    if (!doc) {
      const created = await SettingsModel.create({
        singletonKey: 'global',
        twoFactorEnabled: false,
        aiRouting: { ...DEFAULT_AI_ROUTING },
        aiCooldownMinutes: 5,
      });
      doc = created.toObject() as SettingsDocument;
    }
    return doc;
  },

  async update(patch: Partial<SettingsDocument>): Promise<SettingsDocument> {
    await connectDB();
    const updated = await SettingsModel.findOneAndUpdate(
      { singletonKey: 'global' },
      { $set: patch },
      { new: true, upsert: true },
    ).lean<SettingsDocument>();
    return updated as SettingsDocument;
  },
};
