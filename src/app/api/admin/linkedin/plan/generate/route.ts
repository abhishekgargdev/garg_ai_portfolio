import { z } from 'zod';
import { ok, withAdmin } from '@/lib/api';
import { linkedinSchedulerService } from '@/services/linkedinScheduler.service';

const generatePlanBodySchema = z.object({
  ruleId: z.string().trim().min(1).max(80).optional(),
});

export const POST = withAdmin(async (req, { actor }) => {
  const rawBody = await req.json().catch(() => ({}));
  const { ruleId } = generatePlanBodySchema.parse(rawBody);
  const report = await linkedinSchedulerService.runTaskGenerateUpcomingPosts({
    ruleId,
    actor,
  });
  return ok(report);
});
