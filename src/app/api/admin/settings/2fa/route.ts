import { ok, withAdmin } from '@/lib/api';
import { twoFactorActionSchema } from '@/lib/validators/system';
import { systemSettingsService } from '@/services/system-settings.service';

export const POST = withAdmin(async (req, ctx) => {
  const body = twoFactorActionSchema.parse(await req.json());
  if (body.action === 'setup') {
    const setup = await systemSettingsService.startTwoFactorSetup(ctx.actor);
    return ok(setup);
  }
  if (body.action === 'verify') {
    const enabled = await systemSettingsService.verifyAndEnableTwoFactor(body.code, ctx.actor);
    return ok(enabled);
  }
  const disabled = await systemSettingsService.disableTwoFactor(body.code, ctx.actor);
  return ok(disabled);
});
