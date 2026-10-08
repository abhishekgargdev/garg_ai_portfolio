import mongoose, { Schema, type Model } from 'mongoose';
import {
  NOTIFICATION_SEVERITIES,
  NOTIFICATION_TYPES,
  type NotificationSeverity,
  type NotificationType,
} from '@/constants/dashboard';

export interface NotificationDocument {
  _id: mongoose.Types.ObjectId;
  type: NotificationType;
  severity: NotificationSeverity;
  title: string;
  message: string;
  href: string;
  read: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const notificationSchema = new Schema<NotificationDocument>(
  {
    type: {
      type: String,
      enum: NOTIFICATION_TYPES,
      required: true,
      index: true,
    },
    severity: {
      type: String,
      enum: NOTIFICATION_SEVERITIES,
      default: 'info',
    },
    title: {
      type: String,
      required: true,
      trim: true,
      maxlength: 140,
    },
    message: {
      type: String,
      required: true,
      trim: true,
      maxlength: 400,
    },
    href: {
      type: String,
      default: '',
      trim: true,
      maxlength: 240,
    },
    read: {
      type: Boolean,
      default: false,
      index: true,
    },
  },
  {
    collection: 'notifications',
    timestamps: true,
    versionKey: false,
  },
);

notificationSchema.index({ read: 1, createdAt: -1 });
notificationSchema.index({ createdAt: -1 });

export const NotificationModel: Model<NotificationDocument> =
  (mongoose.models.Notification as Model<NotificationDocument>) ||
  mongoose.model<NotificationDocument>('Notification', notificationSchema);
