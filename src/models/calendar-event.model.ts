import mongoose, { Schema, type Document, type Model } from 'mongoose';
import {
  CALENDAR_COLOR_KEYS,
  CUSTOM_EVENT_TYPES,
  type CalendarColorKey,
  type CustomCalendarEventType,
} from '@/constants/calendar';

export interface CalendarEventDocument extends Document {
  _id: mongoose.Types.ObjectId;
  title: string;
  description: string;
  /** YYYY-MM-DD in configured timezone */
  date: string;
  /** Optional inclusive end date YYYY-MM-DD */
  endDate: string | null;
  allDay: boolean;
  type: CustomCalendarEventType;
  tags: string[];
  link: string;
  isPublic: boolean;
  color: CalendarColorKey;
  createdAt: Date;
  updatedAt: Date;
}

const calendarEventSchema = new Schema<CalendarEventDocument>(
  {
    title: { type: String, required: true, trim: true, maxlength: 160 },
    description: { type: String, default: '', trim: true, maxlength: 2000 },
    date: {
      type: String,
      required: true,
      trim: true,
      match: /^\d{4}-\d{2}-\d{2}$/,
      index: true,
    },
    endDate: {
      type: String,
      default: null,
      trim: true,
      index: true,
    },
    allDay: { type: Boolean, default: true },
    type: {
      type: String,
      enum: CUSTOM_EVENT_TYPES,
      default: 'custom',
      index: true,
    },
    tags: { type: [String], default: [] },
    link: { type: String, default: '', trim: true, maxlength: 1000 },
    isPublic: { type: Boolean, default: false, index: true },
    color: {
      type: String,
      enum: CALENDAR_COLOR_KEYS,
      default: 'teal',
    },
  },
  {
    collection: 'calendar_events',
    timestamps: true,
    versionKey: false,
  },
);

calendarEventSchema.index({ date: 1, isPublic: 1 });
calendarEventSchema.index({ type: 1, date: 1 });
calendarEventSchema.index({ createdAt: -1 });

export const CalendarEventModel: Model<CalendarEventDocument> =
  (mongoose.models.CalendarEvent as Model<CalendarEventDocument>) ||
  mongoose.model<CalendarEventDocument>('CalendarEvent', calendarEventSchema);
