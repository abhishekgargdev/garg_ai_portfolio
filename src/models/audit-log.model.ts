import mongoose, { Schema, type Document, type Model } from 'mongoose';
import { AUDIT_RETENTION_SECONDS } from '@/constants/system';
import type { AuditLogAction } from '@/types/auth';

const AUDIT_LOG_ACTIONS: AuditLogAction[] = [
  'auth.login.success',
  'auth.login.failed',
  'auth.login.locked',
  'auth.bootstrap.claim',
  'auth.logout',
  'profile.update',
  'section.create',
  'section.update',
  'section.delete',
  'section.publish',
  'section.unpublish',
  'section.duplicate',
  'section.revert',
  'section.bulk',
  'section.import',
  'query.update',
  'query.reply',
  'query.delete',
  'query.bulk',
  'query.block',
  'query.template',
  'linkedin.connect',
  'linkedin.disconnect',
  'linkedin.settings',
  'linkedin.post.create',
  'linkedin.post.update',
  'linkedin.post.publish',
  'linkedin.post.delete',
  'linkedin.article',
  'target.create',
  'target.update',
  'target.delete',
  'ai.routing.update',
  'ai.prompt.update',
  'ai.key.reset',
  'media.upload',
  'media.update',
  'media.delete',
  'seo.update',
  'backup.export',
  'backup.import',
  'backup.seed',
  'settings.update',
  'settings.2fa.enable',
  'settings.2fa.disable',
  'settings.sessions.revoke',
  'settings.maintenance',
  'settings.danger',
  'connections.google.connect',
  'connections.update',
  'connections.refresh',
  'connections.disconnect',
  'connections.cron.manual_run',
  'linkedin.post.schedule',
  'linkedin.post.approve',
  'linkedin.post.reject',
  'linkedin.post.undo',
  'linkedin.post.bulk',
  'linkedin.plan.create',
  'linkedin.plan.update',
  'linkedin.plan.delete',
  'linkedin.scheduler.settings',
  'chat.view',
  'chat.update',
  'chat.delete',
  'chat.bulk',
  'chat.export',
  'chat.settings.update',
  'chat.privacy',
  'chat.privacy.purge',
  'chat.block',
  'chat.unblock',
  'chat.visitor.block',
  'chat.convert_query',
  'chat.improvement.create',
  'chat.improvement.resolve',
  'calendar.event.create',
  'calendar.event.update',
  'calendar.event.delete',
  'calendar.event.reschedule',
  'calendar.settings.update',
  'calendar.ics.rotate',
];

export interface AuditLogDocument extends Document {
  _id: mongoose.Types.ObjectId;
  action: AuditLogAction;
  outcome: 'success' | 'failure';
  actorEmail: string;
  entity: string;
  entityId: string;
  before: Record<string, unknown> | null;
  after: Record<string, unknown> | null;
  ipHash: string;
  userAgent: string;
  rememberMe: boolean;
  reason: string;
  createdAt: Date;
  updatedAt: Date;
}

const auditLogMongooseSchema = new Schema<AuditLogDocument>(
  {
    action: { type: String, enum: AUDIT_LOG_ACTIONS, required: true, index: true },
    outcome: { type: String, enum: ['success', 'failure'], required: true, index: true },
    actorEmail: { type: String, default: '', trim: true, lowercase: true, maxlength: 160 },
    entity: { type: String, default: '', trim: true, maxlength: 80, index: true },
    entityId: { type: String, default: '', trim: true, maxlength: 120 },
    before: { type: Schema.Types.Mixed, default: null },
    after: { type: Schema.Types.Mixed, default: null },
    ipHash: { type: String, required: true, trim: true, maxlength: 64, index: true },
    userAgent: { type: String, default: '', trim: true, maxlength: 300 },
    rememberMe: { type: Boolean, default: false },
    reason: { type: String, default: '', trim: true, maxlength: 200 },
  },
  {
    collection: 'audit_logs',
    timestamps: true,
  },
);

auditLogMongooseSchema.index({ action: 1, createdAt: -1 });
auditLogMongooseSchema.index({ entity: 1, createdAt: -1 });
// 90-day automatic retention TTL index
auditLogMongooseSchema.index({ createdAt: 1 }, { expireAfterSeconds: AUDIT_RETENTION_SECONDS });

export const AuditLogModel: Model<AuditLogDocument> =
  (mongoose.models.AuditLog as Model<AuditLogDocument>) ||
  mongoose.model<AuditLogDocument>('AuditLog', auditLogMongooseSchema);
