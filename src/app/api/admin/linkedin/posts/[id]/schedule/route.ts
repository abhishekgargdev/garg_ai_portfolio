import { ok, withAdmin } from '@/lib/api';
import { linkedinSchedulePostSchema } from '@/lib/validators/linkedin';
import { linkedinSchedulerService } from '@/services/linkedinScheduler.service';

export const POST = withAdmin<{ id: string }>(async (req, { params, actor }) => {
  const payload = linkedinSchedulePostSchema.parse(await req.json());
  const result = await linkedinSchedulerService.schedulePost(params.id, payload, actor);
  return ok(result);
});

export const DELETE = withAdmin<{ id: string }>(async (_req, { params, actor }) => {
  const post = await linkedinSchedulerService.cancelSchedule(params.id, actor);
  return ok(post);
});
