import type { ReactNode } from 'react';
import type { z } from 'zod';

export type ContentStatus = 'draft' | 'published';

export type ImportMode = 'merge' | 'replace';

export type AiSuggestMode = 'generate' | 'improve' | 'job-target';

export interface VersionSnapshot {
  version: number;
  savedAt: string;
  data: Record<string, unknown>;
}

export interface SectionDocumentBase {
  _id: string;
  sectionKey?: string;
  status: ContentStatus;
  visible: boolean;
  order: number;
  version: number;
  versions: VersionSnapshot[];
  createdAt: string;
  updatedAt: string;
  [key: string]: unknown;
}

export type FieldType =
  | 'text'
  | 'textarea'
  | 'markdown'
  | 'number'
  | 'url'
  | 'date'
  | 'select'
  | 'tags'
  | 'switch'
  | 'image'
  | 'image-meta'
  | 'video'
  | 'file'
  | 'icon'
  | 'repeater'
  | 'json';

export interface FieldOption {
  label: string;
  value: string;
}

export interface FieldConfig {
  name: string;
  label: string;
  type: FieldType;
  placeholder?: string;
  hint?: string;
  required?: boolean;
  options?: FieldOption[];
  folder?: string;
  accept?: string;
  showInTable?: boolean;
  /** Collapsible group heading for structured Form layouts */
  group?: string;
  groupDescription?: string;
  /** Conditional visibility evaluated against the live form draft */
  visibleWhen?: (draft: Record<string, unknown>) => boolean;
  /** Source field name used to auto-generate and check URL slug uniqueness */
  slugFrom?: string;
  /** Nested sub-fields for 'repeater' field groups (add/remove/reorder) */
  subFields?: FieldConfig[];
  /** Sub-field key displayed as the summary title on each repeater row */
  itemLabelField?: string;
  /** Default item factory when adding a new repeater item */
  defaultItem?: Record<string, unknown>;
}

export interface SectionListColumn {
  key: string;
  label: string;
  align?: 'left' | 'right';
  render?: (row: Record<string, unknown>) => string;
}

export interface SectionFormTab {
  id: string;
  label: string;
  groups: string[];
}

export interface SectionConfig<TSchema extends z.ZodTypeAny = z.ZodTypeAny> {
  key: string;
  label: string;
  singularLabel: string;
  description: string;
  group: 'content' | 'engage' | 'automation' | 'system';
  /** Public route opened by the "View on site" link after save/publish */
  publicPath?: string;
  /** Dedicated admin route path if different from /admin/sections/[key] */
  adminPath?: string;
  /** Marks single-record workspaces such as Profile */
  singleton?: boolean;
  zodSchema: TSchema;
  fields: FieldConfig[];
  formTabs?: SectionFormTab[];
  listColumns?: SectionListColumn[];
  sampleJson: Record<string, unknown>[];
  aiPromptTemplate: string;
  titleField: string;
  subtitleField?: string;
  publicRenderer?: (item: Record<string, unknown>) => ReactNode;
}

export interface ImportRowError {
  row: number;
  errors: string[];
}

export interface ImportResult {
  committed: boolean;
  mode: ImportMode;
  validCount: number;
  errorCount: number;
  errors: ImportRowError[];
  createdIds?: string[];
  updatedIds?: string[];
  replacedCount?: number;
}

export interface AiSuggestResponse {
  suggestion: Record<string, unknown>;
  notes?: Record<string, string>;
  provider: string;
  keyIndex: string;
  latencyMs: number;
  tokens?: number;
  mode?: AiSuggestMode;
}
