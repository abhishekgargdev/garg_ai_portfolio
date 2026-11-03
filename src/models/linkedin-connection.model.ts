import mongoose, { Schema, type Document, type Model } from 'mongoose';

export interface LinkedinConnectionDocument extends Document {
  _id: mongoose.Types.ObjectId;
  singletonKey: string;
  memberUrn: string;
  memberName: string;
  memberHeadline: string;
  memberAvatarUrl: string;
  encryptedAccessToken: string;
  scopes: string[];
  connectedAt: Date;
  expiresAt: Date;
  approvalRequired: boolean;
  lastExpiryNotifiedAt?: Date | null;
  profileSyncCompletedIds: string[];
  createdAt: Date;
  updatedAt: Date;
}

const linkedinConnectionSchema = new Schema<LinkedinConnectionDocument>(
  {
    singletonKey: { type: String, required: true, unique: true, default: 'primary' },
    memberUrn: { type: String, default: '', trim: true, maxlength: 160 },
    memberName: { type: String, default: '', trim: true, maxlength: 160 },
    memberHeadline: { type: String, default: '', trim: true, maxlength: 260 },
    memberAvatarUrl: { type: String, default: '', trim: true, maxlength: 1000 },
    encryptedAccessToken: { type: String, default: '' },
    scopes: { type: [String], default: [] },
    connectedAt: { type: Date, default: Date.now },
    expiresAt: { type: Date, default: () => new Date(0) },
    approvalRequired: { type: Boolean, default: true },
    lastExpiryNotifiedAt: { type: Date, default: null },
    profileSyncCompletedIds: { type: [String], default: [] },
  },
  {
    collection: 'linkedin_connections',
    timestamps: true,
  },
);

export const LinkedinConnectionModel: Model<LinkedinConnectionDocument> =
  (mongoose.models.LinkedinConnection as Model<LinkedinConnectionDocument>) ||
  mongoose.model<LinkedinConnectionDocument>(
    'LinkedinConnection',
    linkedinConnectionSchema,
  );
