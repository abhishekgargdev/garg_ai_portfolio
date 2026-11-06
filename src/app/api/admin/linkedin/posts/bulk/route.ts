import { ok, withAdmin } from '@/lib/api';
import { linkedinBulkScheduleSchema } from '@/lib/validators/linkedin';
import { linkedinSchedulerService } from '@/services/linkedinScheduler.service';

export const POST = withAdmin(async (req, { actor }) => {
  const payload = linkedinBulkScheduleSchema.parse(await req.json());
  const result = await linkedinSchedulerService.bulkScheduleDrafts(payload, actor);
  return ok(result);
});
