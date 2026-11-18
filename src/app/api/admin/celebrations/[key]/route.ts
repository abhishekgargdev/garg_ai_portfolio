import { ok, withAdmin } from '@/lib/api';
import { celebrationDayUpdateSchema } from '@/lib/validators/celebrations';
import { celebrationVerifyService } from '@/services/celebrationVerify.service';

export const GET = withAdmin<{ key: string }>(async (_req, { params }) => {
  const { key } = await params;
  const detail = await celebrationVerifyService.getCelebrationDetail(key);
  return ok(detail);
});

export const PUT = withAdmin<{ key: string }>(async (req, { params }) => {
  const { key } = await params;
  const body = await req.json();
  const patch = celebrationDayUpdateSchema.parse(body);
  const updated = await celebrationVerifyService.updateCelebration(key, patch);
  return ok(updated);
});

export const DELETE = withAdmin<{ key: string }>(async (_req, { params }) => {
  const { key } = await params;
  const result = await celebrationVerifyService.deleteCelebration(key);
  return ok(result);
});
