import { ok, withAdmin } from '@/lib/api';
import { linkedinApprovePostSchema } from '@/lib/validators/linkedin';
import { linkedinSchedulerService } from '@/services/linkedinScheduler.service';

export const POST = withAdmin<{ id: string }>(async (req, { params, actor }) => {
  const rawBody = await req.json().catch(() => ({}));
  const payload = linkedinApprovePostSchema.parse(rawBody);
  const result = await linkedinSchedulerService.approvePost(params.id, payload, actor);
  return ok(result);
});
