import { ok, withAdmin } from '@/lib/api';
import { celebrationVerifyService } from '@/services/celebrationVerify.service';

export const GET = withAdmin<{ key: string }>(async (_req, { params }) => {
  const { key } = await params;
  const occurrences = await celebrationVerifyService.getOccurrencesByKey(key);
  return ok({ key, occurrences }, { count: occurrences.length });
});
