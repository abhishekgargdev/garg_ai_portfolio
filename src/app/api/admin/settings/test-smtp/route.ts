import { ok, withAdmin } from '@/lib/api';
import { testSmtpSchema } from '@/lib/validators/system';
import { systemSettingsService } from '@/services/system-settings.service';

export const POST = withAdmin(async (req, ctx) => {
  const body = testSmtpSchema.parse(await req.json());
  const result = await systemSettingsService.testSmtp(body.recipientEmail, ctx.actor);
  return ok(result);
});
