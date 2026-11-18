import { ok, withAdmin } from '@/lib/api';
import { celebrationVerifyService } from '@/services/celebrationVerify.service';

export const GET = withAdmin(async () => {
  const items = await celebrationVerifyService.listReviewQueue();
  return ok({ items, count: items.length }, { count: items.length });
});
