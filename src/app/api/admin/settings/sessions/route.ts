import { ok, withAdmin } from '@/lib/api';
import { clearSessionCookie } from '@/lib/auth';
import { systemSettingsService } from '@/services/system-settings.service';

export const POST = withAdmin(async (_req, ctx) => {
  const result = await systemSettingsService.revokeAllSessions(ctx.actor);
  const res = ok({
    revoked: true,
    sessionVersion: result.sessionVersion,
  });
  clearSessionCookie(res);
  return res;
});
