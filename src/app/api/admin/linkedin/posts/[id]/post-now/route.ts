import { ok, withAdmin } from '@/lib/api';
import { linkedinSchedulerService } from '@/services/linkedinScheduler.service';

export const POST = withAdmin<{ id: string }>(async (_req, { params, actor }) => {
  const post = await linkedinSchedulerService.publishPostNow(params.id, actor);
  return ok(post);
});
