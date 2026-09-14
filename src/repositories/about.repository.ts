import { connectDB } from '@/lib/db';
import {
  AboutModel,
  CareerClockModel,
  DEFAULT_ABOUT_DATA,
  DEFAULT_CAREER_CLOCK_DATA,
  type AboutDocument,
  type CareerClockDocument,
} from '@/models';
import type { AboutData, CareerClockData } from '@/types/about';

export const aboutRepository = {
  async getOrCreateAbout(): Promise<AboutDocument> {
    await connectDB();
    let doc = await AboutModel.findOne({ singletonKey: 'about' }).lean<AboutDocument>();
    if (!doc) {
      const created = await AboutModel.create({
        singletonKey: 'about',
        ...DEFAULT_ABOUT_DATA,
      });
      doc = created.toObject() as AboutDocument;
    }
    return doc;
  },

  async updateAbout(patch: Partial<AboutData>): Promise<AboutDocument> {
    await connectDB();
    const updated = await AboutModel.findOneAndUpdate(
      { singletonKey: 'about' },
      { $set: patch },
      { new: true, upsert: true },
    ).lean<AboutDocument>();
    return updated as AboutDocument;
  },

  async getOrCreateCareerClock(): Promise<CareerClockDocument> {
    await connectDB();
    let doc = await CareerClockModel.findOne({
      singletonKey: 'career-clock',
    }).lean<CareerClockDocument>();
    if (!doc) {
      const created = await CareerClockModel.create({
        singletonKey: 'career-clock',
        ...DEFAULT_CAREER_CLOCK_DATA,
      });
      doc = created.toObject() as CareerClockDocument;
    }
    return doc;
  },

  async updateCareerClock(patch: Partial<CareerClockData>): Promise<CareerClockDocument> {
    await connectDB();
    const updated = await CareerClockModel.findOneAndUpdate(
      { singletonKey: 'career-clock' },
      { $set: patch },
      { new: true, upsert: true },
    ).lean<CareerClockDocument>();
    return updated as CareerClockDocument;
  },
};
