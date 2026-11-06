import { ok, withAdmin } from '@/lib/api';
import { contentPlanRuleUpdateSchema } from '@/lib/validators/linkedin';
import { linkedinSchedulerService } from '@/services/linkedinScheduler.service';

export const GET = withAdmin<{ id: string }>(async (_req, { params }) => {
  const rule = await linkedinSchedulerService.getPlanRule(params.id);
  return ok(rule);
});

export const PATCH = withAdmin<{ id: string }>(async (req, { params, actor }) => {
  const payload = contentPlanRuleUpdateSchema.parse(await req.json());
  const updated = await linkedinSchedulerService.updatePlanRule(params.id, payload, actor);
  return ok(updated);
});

export const DELETE = withAdmin<{ id: string }>(async (_req, { params, actor }) => {
  await linkedinSchedulerService.deletePlanRule(params.id, actor);
  return ok({ deleted: true, id: params.id });
});
