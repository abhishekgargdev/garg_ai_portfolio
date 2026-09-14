import mongoose, { Schema, type Model } from 'mongoose';
import careerClockSample from '@/data/samples/career-clock.json';
import type { CareerClockData, CareerClockLabels, CareerPeriod } from '@/types/about';

export const DEFAULT_CAREER_CLOCK_DATA: CareerClockData = careerClockSample as CareerClockData;

export interface CareerClockDocument extends CareerClockData {
  _id: mongoose.Types.ObjectId;
  singletonKey: 'career-clock';
  createdAt: Date;
  updatedAt: Date;
}

const periodSubSchema = new Schema<CareerPeriod>(
  {
    company: { type: String, required: true, trim: true },
    role: { type: String, required: true, trim: true },
    start: { type: String, required: true, trim: true },
    end: { type: String, default: null },
    relevant: { type: Boolean, default: true },
  },
  { _id: false },
);

const labelsSubSchema = new Schema<CareerClockLabels>(
  {
    sectionEyebrow: { type: String, default: DEFAULT_CAREER_CLOCK_DATA.customLabels.sectionEyebrow },
    sectionTitle: { type: String, default: DEFAULT_CAREER_CLOCK_DATA.customLabels.sectionTitle },
    sectionSubtitle: { type: String, default: DEFAULT_CAREER_CLOCK_DATA.customLabels.sectionSubtitle },
    totalTitle: { type: String, default: DEFAULT_CAREER_CLOCK_DATA.customLabels.totalTitle },
    relevantTitle: { type: String, default: DEFAULT_CAREER_CLOCK_DATA.customLabels.relevantTitle },
    cardEyebrow: { type: String, default: DEFAULT_CAREER_CLOCK_DATA.customLabels.cardEyebrow },
  },
  { _id: false },
);

const careerClockSchema = new Schema<CareerClockDocument>(
  {
    singletonKey: {
      type: String,
      default: 'career-clock',
      unique: true,
      immutable: true,
    },
    careerStartDate: {
      type: String,
      default: DEFAULT_CAREER_CLOCK_DATA.careerStartDate,
      trim: true,
    },
    periods: {
      type: [periodSubSchema],
      default: () => DEFAULT_CAREER_CLOCK_DATA.periods.map((item) => ({ ...item })),
    },
    customLabels: {
      type: labelsSubSchema,
      default: () => ({ ...DEFAULT_CAREER_CLOCK_DATA.customLabels }),
    },
  },
  {
    timestamps: true,
    versionKey: false,
  },
);

export const CareerClockModel: Model<CareerClockDocument> =
  (mongoose.models.CareerClock as Model<CareerClockDocument>) ||
  mongoose.model<CareerClockDocument>('CareerClock', careerClockSchema);
