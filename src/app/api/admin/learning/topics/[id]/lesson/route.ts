import { z } from 'zod';
import { ok, withAdmin } from '@/lib/api';
import { learningService } from '@/services/learning.service';

const lessonRequestSchema = z.object({
  force: z.boolean().optional().default(false),
});

export const POST = withAdmin(async (req, ctx) => {
  const { id } = await ctx.params;
  const raw = await req.text();
  const body = raw.trim() ? JSON.parse(raw) : {};
  const { force } = lessonRequestSchema.parse(body);
  const topic = await learningService.generateLessonForTopic(id, force);
  return ok(topic, { questionsCount: topic.questions.length });
});
