import { connectDB } from '@/lib/db';
import { PageViewModel } from '@/models/page-view.model';
import { TrackModel } from '@/models/track.model';
import type { TrackEventType } from '@/constants/system';
import type { DeviceType } from '@/lib/validators/tracking';

export interface CreatePageViewRecord {
  path: string;
  referrerHost: string | null;
  deviceType: DeviceType;
}

export interface CreateTrackEventRecord {
  eventType: TrackEventType;
  path: string;
  referrerHost: string | null;
  country: string;
  deviceType: DeviceType;
  ipHash: string;
  meta: Record<string, string | number | boolean>;
}

export const trackingRepository = {
  async createPageView(record: CreatePageViewRecord): Promise<void> {
    await connectDB();
    await PageViewModel.create({
      path: record.path,
      referrerHost: record.referrerHost,
      deviceType: record.deviceType,
    });
  },

  async createTrackEvent(record: CreateTrackEventRecord): Promise<void> {
    await connectDB();
    await TrackModel.create({
      eventType: record.eventType,
      path: record.path,
      referrerHost: record.referrerHost,
      country: record.country,
      deviceType: record.deviceType,
      ipHash: record.ipHash,
      meta: record.meta,
    });
  },
};
