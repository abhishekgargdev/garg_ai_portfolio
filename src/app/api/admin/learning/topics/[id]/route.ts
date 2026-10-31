import { ok, withAdmin } from '@/lib/api';
import { updateLearningTopicSchema } from '@/lib/validators/learning';
import { learningService } from '@/services/learning.service';

export const GET = withAdmin(async (_req, ctx) => {
  const { id } = await ctx.params;
  const topic = await learningService.getTopic(id);
  return ok(topic);
});

export const PATCH = withAdmin(async (req, ctx) => {
  const { id } = await ctx.params;
  const body = await req.json();
  const parsed = updateLearningTopicSchema.parse(body);
  const updated = await learningService.updateTopic(id, parsed);
  return ok(updated);
});

export const DELETE = withAdmin(async (_req, ctx) => {
  const { id } = await ctx.params;
  await learningService.deleteTopic(id);
  return ok({ deleted: true, id });
});
