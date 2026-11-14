import { ok, withAdmin } from '@/lib/api';
import { mailboxAutomationSettingsPatchSchema } from '@/lib/validators/mailboxes';
import { mailboxService } from '@/services/mailbox.service';

export const GET = withAdmin(async () => {
  const settings = await mailboxService.getSettings();
  return ok(settings);
});

export const PATCH = withAdmin(async (req) => {
  const body = await req.json();
  const parsed = mailboxAutomationSettingsPatchSchema.parse(body);
  const updated = await mailboxService.updateSettings(parsed);
  return ok(updated);
});
