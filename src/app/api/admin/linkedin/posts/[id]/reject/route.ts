import { ok, withAdmin } from '@/lib/api';
import { linkedinRejectPostSchema } from '@/lib/validators/linkedin';
import { linkedinSchedulerService } from '@/services/linkedinScheduler.service';

export const POST = withAdmin<{ id: string }>(async (req, { params, actor }) => {
  const rawBody = await req.json().catch(() => ({}));
  const payload = linkedinRejectPostSchema.parse(rawBody);
  const post = await linkedinSchedulerService.rejectPost(params.id, payload, actor);
  return ok(post);
});
