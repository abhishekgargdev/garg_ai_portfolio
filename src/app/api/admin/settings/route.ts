import type { NextRequest } from 'next/server';
import { ok, withAdmin, type AdminRouteContext } from '@/lib/api';
import { updateSystemSettingsSchema } from '@/lib/validators/system';
import { systemSettingsService } from '@/services/system-settings.service';

export const GET = withAdmin(async (_req, ctx) => {
  const settings = await systemSettingsService.getSettings(ctx.session.sid);
  return ok(settings);
});

async function handleSettingsUpdate(req: NextRequest, ctx: AdminRouteContext) {
  const body = updateSystemSettingsSchema.parse(await req.json());
  const updated = await systemSettingsService.updateSettings(body, {
    ...ctx.actor,
    sessionId: ctx.session.sid,
  });
  return ok(updated);
}

export const PATCH = withAdmin(handleSettingsUpdate);

export const PUT = withAdmin(handleSettingsUpdate);
