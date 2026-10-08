import mongoose from 'mongoose';
import sampleNotificationsRaw from '@/data/samples/dashboard-notifications.sample.json';
import { connectDB, isDatabaseConfigured } from '@/lib/db';
import { logger } from '@/lib/logger';
import { NotificationModel, type NotificationDocument } from '@/models/notification.model';
import type { NotificationCreateInput } from '@/lib/validators/dashboard';
import type { NotificationRecord, NotificationsResponseData } from '@/types/dashboard';

// In-memory state used only when MONGODB_URI is not configured in preview
let sampleNotificationsStore: NotificationRecord[] = (
  sampleNotificationsRaw as NotificationRecord[]
).map((item) => ({ ...item }));

function toNotificationRecord(doc: NotificationDocument): NotificationRecord {
  return {
    id: doc._id.toString(),
    type: doc.type,
    severity: doc.severity,
    title: doc.title,
    message: doc.message,
    href: doc.href ?? '',
    read: Boolean(doc.read),
    createdAt: doc.createdAt.toISOString(),
  };
}

export const notificationRepository = {
  /**
   * Lists the latest admin notifications along with total unread count.
   */
  async list(limit = 20): Promise<NotificationsResponseData> {
    if (!isDatabaseConfigured()) {
      const sorted = [...sampleNotificationsStore]
        .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
        .slice(0, limit);
      const unreadCount = sampleNotificationsStore.filter((item) => !item.read).length;
      return { items: sorted, unreadCount };
    }

    try {
      await connectDB();
      const [docs, unreadCount] = await Promise.all([
        NotificationModel.find().sort({ createdAt: -1 }).limit(limit).lean<NotificationDocument[]>(),
        NotificationModel.countDocuments({ read: false }),
      ]);

      return {
        items: docs.map(toNotificationRecord),
        unreadCount,
      };
    } catch (err) {
      logger.warn('Notification query fell back to sample store', { error: err });
      const unreadCount = sampleNotificationsStore.filter((item) => !item.read).length;
      return {
        items: sampleNotificationsStore.slice(0, limit),
        unreadCount,
      };
    }
  },

  /**
   * Creates a new notification entry in MongoDB (or in-memory store when DB is unconfigured).
   */
  async create(input: NotificationCreateInput): Promise<NotificationRecord> {
    const dispatchPush = (record: NotificationRecord) => {
      void import('@/services/push.service')
        .then(({ pushService }) =>
          pushService.dispatchFromAdminNotification({
            type: record.type,
            severity: record.severity,
            title: record.title,
            href: record.href || undefined,
          }),
        )
        .catch(() => undefined);
    };

    if (!isDatabaseConfigured()) {
      const created: NotificationRecord = {
        id: `notif-${Date.now()}`,
        type: input.type,
        severity: input.severity,
        title: input.title,
        message: input.message,
        href: input.href ?? '',
        read: false,
        createdAt: new Date().toISOString(),
      };
      sampleNotificationsStore = [created, ...sampleNotificationsStore].slice(0, 50);
      dispatchPush(created);
      return created;
    }

    await connectDB();
    const doc = await NotificationModel.create({
      type: input.type,
      severity: input.severity,
      title: input.title,
      message: input.message,
      href: input.href ?? '',
      read: false,
    });
    const record = toNotificationRecord(doc);
    dispatchPush(record);
    return record;
  },

  /**
   * Marks either a single notification or all unread notifications as read.
   */
  async markRead(input: { id?: string; markAll?: boolean }): Promise<{ unreadCount: number }> {
    if (!isDatabaseConfigured()) {
      sampleNotificationsStore = sampleNotificationsStore.map((item) => {
        if (input.markAll || (input.id && item.id === input.id)) {
          return { ...item, read: true };
        }
        return item;
      });
      return {
        unreadCount: sampleNotificationsStore.filter((item) => !item.read).length,
      };
    }

    await connectDB();
    if (input.markAll) {
      await NotificationModel.updateMany({ read: false }, { $set: { read: true } });
    } else if (input.id && mongoose.Types.ObjectId.isValid(input.id)) {
      await NotificationModel.updateOne(
        { _id: new mongoose.Types.ObjectId(input.id) },
        { $set: { read: true } },
      );
    }

    const unreadCount = await NotificationModel.countDocuments({ read: false });
    return { unreadCount };
  },
};
