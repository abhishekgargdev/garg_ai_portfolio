import { Schema, type SchemaDefinition, type SchemaOptions } from 'mongoose';
import { VERSION_HISTORY_LIMIT } from '@/constants/routes';
import type { ContentStatus, VersionSnapshot } from '@/types/section';

export interface BaseDocumentFields {
  status: ContentStatus;
  visible: boolean;
  order: number;
  version: number;
  versions: VersionSnapshot[];
  createdAt: Date;
  updatedAt: Date;
}

const versionSnapshotSchema = new Schema(
  {
    version: { type: Number, required: true },
    savedAt: { type: String, required: true },
    data: { type: Schema.Types.Mixed, required: true },
  },
  { _id: false },
);

/**
 * Shared base fields applied to every portfolio content model:
 * status ('draft' | 'published'), visible, order, version counter, and last-5-versions history.
 */
export const baseModelFields: SchemaDefinition = {
  status: {
    type: String,
    enum: ['draft', 'published'],
    default: 'draft',
    index: true,
  },
  visible: {
    type: Boolean,
    default: true,
    index: true,
  },
  order: {
    type: Number,
    default: 0,
    index: true,
  },
  version: {
    type: Number,
    default: 1,
    min: 1,
  },
  versions: {
    type: [versionSnapshotSchema],
    default: [],
  },
};

export const baseSchemaOptions: SchemaOptions = {
  timestamps: true,
  versionKey: false,
};

/**
 * Pure helper that appends a snapshot of the previous document state and caps history to last 5.
 */
export function buildNextVersionHistory(
  existingVersions: VersionSnapshot[] = [],
  currentVersion: number,
  snapshotData: Record<string, unknown>,
): { nextVersion: number; nextVersions: VersionSnapshot[] } {
  const sanitized = { ...snapshotData };
  delete sanitized._id;
  delete sanitized.versions;
  delete sanitized.createdAt;
  delete sanitized.updatedAt;

  const entry: VersionSnapshot = {
    version: currentVersion,
    savedAt: new Date().toISOString(),
    data: sanitized,
  };

  const trimmed = [...existingVersions, entry].slice(-VERSION_HISTORY_LIMIT);
  return {
    nextVersion: currentVersion + 1,
    nextVersions: trimmed,
  };
}

/**
 * Helper to create a Mongoose schema inheriting all base portfolio fields, timestamps, and indexes.
 */
export function createPortfolioSchema<T extends SchemaDefinition>(
  fields: T,
  extraOptions?: SchemaOptions,
): Schema {
  const schema = new Schema(
    {
      ...fields,
      ...baseModelFields,
    },
    {
      ...baseSchemaOptions,
      ...extraOptions,
    },
  );

  schema.index({ status: 1, visible: 1, order: 1 });
  return schema;
}
