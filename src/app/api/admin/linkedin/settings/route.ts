import { ok, withAdmin } from '@/lib/api';
import { schedulerSettingsPatchSchema } from '@/lib/validators/linkedin';
import { linkedinSchedulerService } from '@/services/linkedinScheduler.service';

export const GET = withAdmin(async () => {
  const settings = await linkedinSchedulerService.getSettings();
  return ok(settings);
});

const updateSettings = withAdmin(async (req, { actor }) => {
  const payload = schedulerSettingsPatchSchema.parse(await req.json());
  const updated = await linkedinSchedulerService.updateSettings(payload, actor);
  return ok(updated);
});

export const PUT = updateSettings;
export const PATCH = updateSettings;
