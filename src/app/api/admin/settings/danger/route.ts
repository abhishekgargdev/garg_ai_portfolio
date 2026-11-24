import { ok, withAdmin } from '@/lib/api';
import { dangerZoneActionSchema } from '@/lib/validators/system';
import { systemSettingsService } from '@/services/system-settings.service';

export const POST = withAdmin(async (req, ctx) => {
  const body = dangerZoneActionSchema.parse(await req.json());
  const result = await systemSettingsService.runDangerAction(body, ctx.actor);
  return ok(result);
});
