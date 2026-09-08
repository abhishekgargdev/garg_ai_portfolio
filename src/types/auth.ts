export interface AdminSessionPayload {
  sub: string;
  email: string;
  role: 'admin';
  rememberMe?: boolean;
  sv?: number;
  sid?: string;
  iat?: number;
  exp?: number;
}

export interface AuthSessionInfo {
  authenticated: boolean;
  email: string | null;
  role: 'admin' | null;
  rememberMe: boolean;
  expiresAt: string | null;
  twoFactorEnabled?: boolean;
  needsBootstrap?: boolean;
}

export type AuditLogAction =
  | 'auth.login.success'
  | 'auth.login.failed'
  | 'auth.login.locked'
  | 'auth.bootstrap.claim'
  | 'auth.logout'
  | 'profile.update'
  | 'section.create'
  | 'section.update'
  | 'section.delete'
  | 'section.publish'
  | 'section.unpublish'
  | 'section.duplicate'
  | 'section.revert'
  | 'section.bulk'
  | 'section.import'
  | 'query.update'
  | 'query.reply'
  | 'query.delete'
  | 'query.bulk'
  | 'query.block'
  | 'query.template'
  | 'linkedin.connect'
  | 'linkedin.disconnect'
  | 'linkedin.settings'
  | 'linkedin.post.create'
  | 'linkedin.post.update'
  | 'linkedin.post.publish'
  | 'linkedin.post.delete'
  | 'linkedin.post.schedule'
  | 'linkedin.post.approve'
  | 'linkedin.post.reject'
  | 'linkedin.post.undo'
  | 'linkedin.post.bulk'
  | 'linkedin.plan.create'
  | 'linkedin.plan.update'
  | 'linkedin.plan.delete'
  | 'linkedin.scheduler.settings'
  | 'linkedin.article'
  | 'target.create'
  | 'target.update'
  | 'target.delete'
  | 'ai.routing.update'
  | 'ai.prompt.update'
  | 'ai.key.reset'
  | 'media.upload'
  | 'media.update'
  | 'media.delete'
  | 'seo.update'
  | 'backup.export'
  | 'backup.import'
  | 'backup.seed'
  | 'settings.update'
  | 'settings.2fa.enable'
  | 'settings.2fa.disable'
  | 'settings.sessions.revoke'
  | 'settings.maintenance'
  | 'settings.danger'
  | 'connections.google.connect'
  | 'connections.update'
  | 'connections.refresh'
  | 'connections.disconnect'
  | 'connections.cron.manual_run'
  | 'chat.view'
  | 'chat.update'
  | 'chat.delete'
  | 'chat.bulk'
  | 'chat.export'
  | 'chat.settings.update'
  | 'chat.privacy'
  | 'chat.privacy.purge'
  | 'chat.block'
  | 'chat.unblock'
  | 'chat.visitor.block'
  | 'chat.convert_query'
  | 'chat.improvement.create'
  | 'chat.improvement.resolve'
  | 'calendar.event.create'
  | 'calendar.event.update'
  | 'calendar.event.delete'
  | 'calendar.event.reschedule'
  | 'calendar.settings.update'
  | 'calendar.ics.rotate';

export interface AuditLogRecord {
  id: string;
  action: AuditLogAction;
  outcome: 'success' | 'failure';
  actorEmail: string;
  entity?: string;
  entityId?: string;
  before?: Record<string, unknown> | null;
  after?: Record<string, unknown> | null;
  ipHash: string;
  userAgent: string;
  rememberMe: boolean;
  reason: string;
  createdAt: string;
}
