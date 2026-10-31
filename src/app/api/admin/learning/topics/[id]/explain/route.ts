import { ok, withAdmin } from '@/lib/api';
import { explainTopicInputSchema } from '@/lib/validators/learning';
import { learningService } from '@/services/learning.service';

export const POST = withAdmin(async (req, ctx) => {
  const { id } = await ctx.params;
  const body = await req.json();
  const parsed = explainTopicInputSchema.parse(body);
  const result = await learningService.explainTopicDifferently(id, parsed.style, parsed.force);
  return ok(result, { style: parsed.style });
});
