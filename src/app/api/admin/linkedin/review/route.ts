import { ok, withAdmin } from '@/lib/api';
import { reviewQueueActionSchema } from '@/lib/validators/linkedin';
import { linkedinSchedulerService } from '@/services/linkedinScheduler.service';

export const GET = withAdmin(async (req) => {
  const countOnly = req.nextUrl.searchParams.get('countOnly') === '1';
  if (countOnly) {
    const pendingCount = await linkedinSchedulerService.getReviewQueueCount();
    return ok({ pendingCount });
  }
  const queue = await linkedinSchedulerService.getReviewQueue();
  return ok(queue, { pendingCount: queue.pendingCount });
});

export const POST = withAdmin(async (req, { actor }) => {
  const payload = reviewQueueActionSchema.parse(await req.json());

  if (payload.action === 'approve') {
    const result = await linkedinSchedulerService.approvePost(
      payload.postId,
      {
        scheduledDate: payload.scheduledDate,
        preferredTime: payload.preferredTime,
        autopilot: payload.autopilot,
      },
      actor,
    );
    return ok(result);
  }

  if (payload.action === 'reject') {
    const post = await linkedinSchedulerService.rejectPost(
      payload.postId,
      { reason: payload.reason },
      actor,
    );
    return ok(post);
  }

  const post = await linkedinSchedulerService.regenerateAutoDraft(
    payload.postId,
    payload.instruction,
    actor,
  );
  return ok(post);
});
