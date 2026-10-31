import { ok, withAdmin } from '@/lib/api';
import { topicFollowUpInputSchema } from '@/lib/validators/learning';
import { learningService } from '@/services/learning.service';

export const POST = withAdmin(async (req, ctx) => {
  const { id } = await ctx.params;
  const body = await req.json();
  const parsed = topicFollowUpInputSchema.parse(body);
  const result = await learningService.askTopicFollowUp(id, parsed);
  return ok(result);
});
