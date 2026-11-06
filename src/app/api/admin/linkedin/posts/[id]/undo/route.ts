import { ok, withAdmin } from '@/lib/api';
import { linkedinSchedulerService } from '@/services/linkedinScheduler.service';

export const POST = withAdmin<{ id: string }>(async (_req, { params, actor }) => {
  const result = await linkedinSchedulerService.undoLastPosted(params.id, actor);
  return ok(result);
});
