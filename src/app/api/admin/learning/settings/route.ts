import { ok, withAdmin } from '@/lib/api';
import { updateLearningSettingsSchema } from '@/lib/validators/learning';
import { learningService } from '@/services/learning.service';

export const PATCH = withAdmin(async (req) => {
  const body = await req.json();
  const parsed = updateLearningSettingsSchema.parse(body);
  const profile = await learningService.updateSettings(parsed);
  return ok(profile);
});
