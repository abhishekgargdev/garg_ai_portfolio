import { ok, withAdmin } from '@/lib/api';
import { contentPlanRuleCreateSchema } from '@/lib/validators/linkedin';
import { linkedinSchedulerService } from '@/services/linkedinScheduler.service';

export const GET = withAdmin(async () => {
  const rules = await linkedinSchedulerService.listPlanRules();
  return ok(rules, { count: rules.length });
});

export const POST = withAdmin(async (req, { actor }) => {
  const payload = contentPlanRuleCreateSchema.parse(await req.json());
  const rule = await linkedinSchedulerService.createPlanRule(payload, actor);
  return ok(rule, undefined, 201);
});
